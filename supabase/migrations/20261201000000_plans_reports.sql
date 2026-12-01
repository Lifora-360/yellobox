-- YelloBox phases 3 to 5: plans and payments, partner alerts, and the owner's report.
-- Plans are bought two ways:
--   * at the counter (cash, UPI or card taken by staff): staff_sell_plan
--   * in the customer app, online: start_plan_payment makes a pending payment, the plan-checkout
--     edge function turns it into a Razorpay payment link, and the razorpay-webhook edge function
--     calls confirm_plan_payment when Razorpay says it is paid.
-- A plan runs 30 days. Buying again while one is running adds 30 days after it ends.

alter table public.payments add column if not exists plan_code text references public.plans;
alter table public.payments drop constraint if exists payments_method_check;
alter table public.payments add constraint payments_method_check
  check (method in ('upi', 'card', 'netbanking', 'cash', 'plan', 'credit', 'online'));
alter table public.payments add column if not exists link_url text;

-- Price of a plan with GST when the station has it switched on.
create or replace function public.plan_price(p_plan text, p_station uuid)
returns table (amount numeric, gst numeric)
language sql stable security definer set search_path = public as $$
  select p.price_inr::numeric,
         case when s.gst_enabled then round(p.price_inr * s.gst_rate / 100, 2) else 0 end
    from plans p left join station_settings s on s.station_id = p_station
   where p.code = p_plan and p.active
$$;

-- Give a customer 30 days of a plan, starting today or the day after their current plan ends.
create or replace function public.grant_plan(p_customer uuid, p_station uuid, p_plan text) returns public.subscriptions
language plpgsql security definer set search_path = public as $$
declare last_end date; sub subscriptions;
begin
  select max(ends_on) into last_end from subscriptions
   where customer_id = p_customer and status in ('active', 'paused') and ends_on >= today_ist();
  insert into subscriptions (customer_id, station_id, plan_code, starts_on, ends_on)
  values (p_customer, p_station, p_plan, coalesce(last_end + 1, today_ist()), coalesce(last_end + 1, today_ist()) + 29)
  returning * into sub;
  insert into notifications (user_id, body)
  values (p_customer, 'Your ' || (select name from plans where code = p_plan) || ' plan runs from '
          || to_char(sub.starts_on, 'DD Mon') || ' to ' || to_char(sub.ends_on, 'DD Mon') || '.');
  return sub;
end $$;

-- Counter sale: staff take the money and the plan starts.
create or replace function public.staff_sell_plan(p_phone text, p_plan text, p_method text default 'cash') returns jsonb
language plpgsql security definer set search_path = public as $$
declare c profiles; pr record; sub subscriptions;
begin
  if not is_staff() then raise exception 'Only station staff can sell plans.'; end if;
  if p_method not in ('cash', 'upi', 'card') then return jsonb_build_object('ok', false, 'message', 'Choose cash, UPI or card.'); end if;
  select * into c from profiles where phone = p_phone and role = 'customer';
  if not found then
    return jsonb_build_object('ok', false, 'message', 'No customer with that number. Ask them to sign in to the YelloBox app once first.');
  end if;
  select * into pr from plan_price(p_plan, my_station());
  if pr.amount is null then return jsonb_build_object('ok', false, 'message', 'That plan isn''t available.'); end if;
  if c.station_id is null then update profiles set station_id = my_station() where id = c.id; end if;
  sub := grant_plan(c.id, my_station(), p_plan);
  insert into payments (customer_id, subscription_id, plan_code, amount_inr, gst_inr, method, status)
  values (c.id, sub.id, p_plan, pr.amount + pr.gst, pr.gst, p_method, 'paid');
  return jsonb_build_object('ok', true, 'message',
    coalesce(c.full_name, 'The customer') || '''s plan runs ' || to_char(sub.starts_on, 'DD Mon') || ' to ' || to_char(sub.ends_on, 'DD Mon') || '.');
end $$;

-- Customer starts an online payment. Returns the pending payment for the checkout function.
create or replace function public.start_plan_payment(p_plan text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me profiles; st uuid; pr record; pay payments;
begin
  select * into me from profiles where id = auth.uid();
  if not found or me.role <> 'customer' or not me.active then
    return jsonb_build_object('ok', false, 'message', 'Sign in with your mobile number to buy a plan.');
  end if;
  st := coalesce(me.station_id, (select id from stations where active order by created_at limit 1));
  select * into pr from plan_price(p_plan, st);
  if pr.amount is null then return jsonb_build_object('ok', false, 'message', 'That plan isn''t available.'); end if;
  insert into payments (customer_id, plan_code, amount_inr, gst_inr, method, status)
  values (me.id, p_plan, pr.amount + pr.gst, pr.gst, 'online', 'pending')
  returning * into pay;
  return jsonb_build_object('ok', true, 'message', 'Payment started.', 'payment_id', pay.id, 'amount', pay.amount_inr,
                            'phone', me.phone, 'name', me.full_name, 'plan', (select name from plans where code = p_plan));
end $$;

-- Called only by the payment webhook (service role) once Razorpay confirms. Safe to call twice.
create or replace function public.confirm_plan_payment(p_payment uuid, p_ref text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare pay payments; me profiles; st uuid; sub subscriptions;
begin
  select * into pay from payments where id = p_payment for update;
  if not found then return jsonb_build_object('ok', false, 'message', 'Payment not found.'); end if;
  if pay.status = 'paid' then return jsonb_build_object('ok', true, 'message', 'Already confirmed.'); end if;
  select * into me from profiles where id = pay.customer_id;
  st := coalesce(me.station_id, (select id from stations where active order by created_at limit 1));
  if me.station_id is null then update profiles set station_id = st where id = me.id; end if;
  sub := grant_plan(pay.customer_id, st, pay.plan_code);
  update payments set status = 'paid', provider_ref = p_ref, subscription_id = sub.id where id = pay.id;
  return jsonb_build_object('ok', true, 'message', 'Plan started.');
end $$;

-- ---------------------------------------------------------------- partner alerts
-- Tell a partner when a pickup or delivery is given to them.
create or replace function public.on_partner_assigned() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.pickup_partner_id is not null and new.pickup_partner_id is distinct from old.pickup_partner_id then
    insert into notifications (user_id, order_id, body, channels)
    values (new.pickup_partner_id, new.id, 'New pickup ' || new.code || ': ' || new.address, '{in_app}');
  end if;
  if new.delivery_partner_id is not null and new.delivery_partner_id is distinct from old.delivery_partner_id then
    insert into notifications (user_id, order_id, body, channels)
    values (new.delivery_partner_id, new.id, 'Delivery ' || new.code || ' is yours: ' || new.address, '{in_app}');
  end if;
  return null;
end $$;

drop trigger if exists order_partner_assigned on public.orders;
create trigger order_partner_assigned after update on public.orders
  for each row execute function public.on_partner_assigned();

-- ---------------------------------------------------------------- owner's report
create or replace function public.station_report(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare st uuid := my_station(); r jsonb;
begin
  if not is_manager() then raise exception 'Only the owner and managers can see reports.'; end if;
  select jsonb_build_object(
    'orders',     count(*),
    'delivered',  count(*) filter (where stage = 'delivered'),
    'cancelled',  count(*) filter (where stage = 'cancelled'),
    'walk_in',    count(*) filter (where walk_in),
    'flagged',    count(*) filter (where flag is not null),
    'kg',         coalesce(sum(weight_kg) filter (where stage <> 'cancelled'), 0),
    'by_service', coalesce((select jsonb_object_agg(service, n) from (
                    select service, count(*) n from orders
                     where station_id = st and pickup_date between p_from and p_to group by service) s), '{}'::jsonb)
  ) into r
  from orders where station_id = st and pickup_date between p_from and p_to;

  r := r || jsonb_build_object(
    'revenue', coalesce((select sum(p.amount_inr) from payments p
                          left join orders o on o.id = p.order_id
                          left join subscriptions s on s.id = p.subscription_id
                         where p.status = 'paid' and coalesce(o.station_id, s.station_id) = st
                           and (p.created_at at time zone 'Asia/Kolkata')::date between p_from and p_to), 0),
    'gst',     coalesce((select sum(p.gst_inr) from payments p
                          left join orders o on o.id = p.order_id
                          left join subscriptions s on s.id = p.subscription_id
                         where p.status = 'paid' and coalesce(o.station_id, s.station_id) = st
                           and (p.created_at at time zone 'Asia/Kolkata')::date between p_from and p_to), 0),
    'plans_sold', (select count(*) from subscriptions where station_id = st
                    and (created_at at time zone 'Asia/Kolkata')::date between p_from and p_to),
    'active_plans', (select count(*) from subscriptions where station_id = st and status = 'active'
                      and today_ist() between starts_on and ends_on));
  return r;
end $$;

-- ---------------------------------------------------------------- access
do $$
declare f text;
begin
  foreach f in array array['staff_sell_plan(text, text, text)', 'start_plan_payment(text)', 'station_report(date, date)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  -- Internal: used by the functions above, or by the payment webhook with the service key.
  foreach f in array array['plan_price(text, uuid)', 'grant_plan(uuid, uuid, text)', 'confirm_plan_payment(uuid, text)', 'on_partner_assigned()'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
  grant execute on function public.confirm_plan_payment(uuid, text) to service_role;
end $$;

-- Staff can see the plans their customers hold (counter staff included), not only managers.
drop policy if exists subs_staff_read on public.subscriptions;
create policy subs_staff_read on public.subscriptions for select to authenticated
  using (public.is_staff() and station_id = public.my_station());
