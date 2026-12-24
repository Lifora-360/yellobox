-- Bills after weighing, phone alerts, and a weight on every order.
--   * Weight: a pickup can't be finished, and a crate or walk-in can't be checked in, without one.
--   * Bills: made from the weight when the crate is collected (or checked in at the counter), with the
--     same rules as the estimate in the app (packages/core/src/domain.ts, priceOrder). If the station
--     corrects the weight, an unpaid bill is worked out again. A paid bill never changes.
--   * Payment: staff record cash, UPI or card. Customers can pay online once station_settings.online_payments
--     is switched on (needs the Razorpay keys, see supabase/functions/plan-checkout).
--   * Phone alerts: every row added to notifications is also sent to the person's phone by the
--     send-push edge function. Station staff now hear about new bookings and cancellations.
-- Safe to run twice.

alter table public.station_settings add column if not exists online_payments boolean not null default false;

-- ---------------------------------------------------------------- bills
create table if not exists public.order_bills (
  order_id    uuid primary key references public.orders on delete cascade,
  station_id  uuid not null references public.stations,
  kg          numeric(6,2) not null,
  lines       jsonb not null,                        -- [{"label": "...", "amount": 0}]
  gst         numeric(10,2) not null default 0,      -- included in total
  total       numeric(10,2) not null,
  status      text not null check (status in ('due', 'paid', 'covered')),  -- covered: nothing to pay
  method      text,
  paid_at     timestamptz,
  taken_by    uuid references public.profiles,       -- the staff member who took the money
  created_at  timestamptz not null default now()
);
create index if not exists order_bills_due_idx on public.order_bills (station_id, created_at) where status = 'due';
alter table public.order_bills enable row level security;
drop policy if exists bills_read on public.order_bills;
create policy bills_read on public.order_bills for select to authenticated using (public.can_see_order(order_id));
-- Written only by the functions below.
revoke insert, update, delete on public.order_bills from anon, authenticated;

-- 2.50 -> "2.5", 3.00 -> "3"
create or replace function public.tidy_number(n numeric) returns text
language sql immutable set search_path = public as $$
  select trim(trailing '.' from to_char(n, 'FM999999990.99'))
$$;

-- Work out the bill for an order from its weight, and tell the customer when there is something to pay.
create or replace function public.make_bill(p_order uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  o orders; s station_settings; sv services; pl plans; old order_bills;
  used_kg numeric; used_n int; extra numeric; billed numeric;
  sub numeric := 0; tax numeric := 0; tot numeric; ls jsonb := '[]';
begin
  select * into o from orders where id = p_order;
  if not found or coalesce(o.weight_kg, 0) <= 0 then return; end if;
  select * into old from order_bills where order_id = o.id for update;
  if found and old.status = 'paid' then return; end if;
  select * into s from station_settings where station_id = o.station_id;
  select * into sv from services where station_id = o.station_id and code = o.service;
  if s.station_id is null or sv.code is null then return; end if;

  -- The plan covers the order if a pickup is left on it that day. Orders booked earlier use it first.
  if sv.in_plan then
    select p.* into pl from subscriptions x join plans p on p.code = x.plan_code
     where x.customer_id = o.customer_id and x.status = 'active' and o.pickup_date between x.starts_on and x.ends_on
     order by x.starts_on limit 1;
    if pl.code is not null then
      select count(*), coalesce(sum(coalesce(e.weight_kg, e.est_kg, 0)), 0) into used_n, used_kg
        from orders e join services es on es.station_id = e.station_id and es.code = e.service and es.in_plan
       where e.customer_id = o.customer_id and e.pickup_date = o.pickup_date and e.stage <> 'cancelled'
         and e.id <> o.id and (e.created_at, e.id) < (o.created_at, o.id);
      if used_n >= pl.pickups_per_day then pl := null; end if;
    end if;
  end if;

  if pl.code is not null then
    ls := ls || jsonb_build_object('label', 'Covered by the ' || pl.name || ' plan', 'amount', 0);
    extra := greatest(0, o.weight_kg - greatest(0, pl.kg_per_day - used_kg));
    if extra > 0 then
      sub := round(extra * s.extra_kg_rate);
      ls := ls || jsonb_build_object('label', 'Over the daily limit: ' || tidy_number(extra) || ' kg × ₹' || tidy_number(s.extra_kg_rate), 'amount', sub);
    end if;
  else
    billed := greatest(s.min_kg, o.weight_kg);
    sub := round(billed * sv.rate_per_kg);
    ls := ls || jsonb_build_object('label', sv.name || ': ' || tidy_number(billed) || ' kg'
                || case when o.weight_kg < s.min_kg then ' minimum' else '' end || ' × ₹' || tidy_number(sv.rate_per_kg), 'amount', sub);
  end if;
  if s.gst_enabled then
    tax := round(sub * s.gst_rate / 100);
    if tax > 0 then ls := ls || jsonb_build_object('label', 'GST ' || tidy_number(s.gst_rate) || '%', 'amount', tax); end if;
  end if;
  if o.express_fee > 0 then ls := ls || jsonb_build_object('label', 'Express', 'amount', o.express_fee); end if;
  tot := sub + tax + o.express_fee;

  insert into order_bills (order_id, station_id, kg, lines, gst, total, status)
  values (o.id, o.station_id, o.weight_kg, ls, tax, tot, case when tot > 0 then 'due' else 'covered' end)
  on conflict (order_id) do update
     set kg = excluded.kg, lines = excluded.lines, gst = excluded.gst, total = excluded.total, status = excluded.status;

  if tot > 0 and old.total is distinct from tot then
    insert into notifications (user_id, order_id, body)
    values (o.customer_id, o.id, case when old.order_id is null then 'Your bill for ' || o.code || ' is ₹' else 'The station weighed ' || o.code || ' again. Your bill is now ₹' end
            || tidy_number(tot) || ' for ' || tidy_number(o.weight_kg) || ' kg.');
  elsif tot = 0 and old.total > 0 then
    insert into notifications (user_id, order_id, body)
    values (o.customer_id, o.id, 'The station weighed ' || o.code || ' again. Your plan covers it, so there is nothing to pay.');
  end if;
end $$;

-- A bill is made the first time a collected order has a weight, and again if the weight changes.
create or replace function public.on_order_weighed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.weight_kg is distinct from old.weight_kg and new.stage not in ('requested', 'pickup_assigned', 'cancelled') then
    perform make_bill(new.id);
  elsif new.stage is distinct from old.stage and new.stage in ('collected', 'at_station', 'cleaning', 'cleaned', 'out_for_delivery', 'delivered')
        and not exists (select 1 from order_bills where order_id = new.id) then
    perform make_bill(new.id);
  end if;
  return null;
end $$;
drop trigger if exists order_weighed on public.orders;
create trigger order_weighed after update on public.orders
  for each row execute function public.on_order_weighed();

-- ---------------------------------------------------------------- weight is required
-- Null when the weight is fine, otherwise what to tell the person.
create or replace function public.weight_problem(p_weight numeric) returns text
language sql immutable set search_path = public as $$
  select case when coalesce(p_weight, 0) <= 0 then 'Weigh the crate and enter the weight first.'
              when p_weight < 0.05 or p_weight > 100 then 'Check the weight. It should be in kg, up to 100.' end
$$;

create or replace function public.partner_collect(p_order uuid, p_seal text, p_weight numeric default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare o orders; c text; w numeric; bad text;
begin
  select * into o from orders where id = p_order for update;
  if not found or o.pickup_partner_id is distinct from auth.uid() then raise exception 'This pickup isn''t assigned to you.'; end if;
  if o.stage <> 'pickup_assigned' then return result(false, 'This pickup is already done.', o); end if;
  if not exists (select 1 from photos where order_id = o.id and kind = 'pickup') then
    return result(false, 'Take at least one photo of the utensils before sealing.', o);
  end if;
  w := coalesce(nullif(p_weight, 0), o.weight_kg);
  bad := weight_problem(w);
  if bad is not null then return result(false, bad, o); end if;
  c := fix_seal(o, p_seal);
  update orders set pickup_seal = c, stage = 'collected', weight_kg = round(w, 2) where id = o.id returning * into o;
  return result(true, 'Sealed with ' || c || '. Take the crate to the station.', o);
end $$;

create or replace function public.station_receive(p_order uuid, p_seal text, p_weight numeric default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare o orders; c text := clean_seal(p_seal); w numeric; bad text;
begin
  if not is_staff() then raise exception 'Only station staff can receive crates.'; end if;
  select * into o from orders where id = p_order and station_id = my_station() for update;
  if not found then raise exception 'Order not found.'; end if;
  if o.stage <> 'collected' then return result(false, 'This order isn''t waiting to be received.', o); end if;
  if c is distinct from o.pickup_seal then
    update orders set flag = 'Seal mismatch at station: expected ' || o.pickup_seal || ', scanned ' || c where id = o.id returning * into o;
    update seals set status = 'broken' where code = o.pickup_seal;
    return result(false, 'Seal does not match. The order is flagged. Photograph the crate before opening it.', o);
  end if;
  w := coalesce(nullif(p_weight, 0), o.weight_kg);
  bad := weight_problem(w);
  if bad is not null then return result(false, bad, o); end if;
  update seals set status = 'verified' where code = c;
  update orders set stage = 'at_station', weight_kg = round(w, 2) where id = o.id returning * into o;
  return result(true, 'Seal matches. Crate received.', o);
end $$;

create or replace function public.station_walk_in(
  p_phone text, p_name text, p_service service_code, p_items jsonb default '[]',
  p_weight numeric default null, p_crates int default 1, p_fragile boolean default false,
  p_fragile_note text default null, p_speed text default 'regular'
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c profiles; s station_settings; o orders; it jsonb; bad text; nowt time := (now() at time zone 'Asia/Kolkata')::time;
begin
  if not is_staff() then raise exception 'Only station staff can take walk-ins.'; end if;
  if p_phone !~ '^\+91[6-9][0-9]{9}$' then return result(false, 'Enter the customer''s 10-digit mobile number.'); end if;
  if p_crates not between 1 and 4 then return result(false, 'Choose 1 to 4 crates.'); end if;
  if coalesce(p_speed, 'regular') not in ('regular', 'express') then return result(false, 'Choose Regular or Express.'); end if;
  bad := weight_problem(p_weight);
  if bad is not null then return result(false, bad); end if;
  if exists (select 1 from profiles where phone = p_phone and role in ('partner', 'staff')) then
    return result(false, 'That number belongs to a YelloBox team member.');
  end if;
  c := ensure_customer(p_phone, p_name, null, my_station());
  select * into s from station_settings where station_id = my_station();
  insert into orders (station_id, customer_id, service, stage, pickup_date, slot, pickup_time, speed, express_fee,
                      crates, fragile, fragile_note, address, weight_kg, walk_in)
  values (my_station(), c.id, p_service, 'requested', today_ist(),
          case when nowt < '14:00' then 'morning' else 'evening' end::pickup_slot, nowt, coalesce(p_speed, 'regular'),
          case when p_speed = 'express' then coalesce(s.express_fee, 20) else 0 end,
          p_crates, p_fragile, nullif(trim(p_fragile_note), ''), 'Walk-in at the station', round(p_weight, 2), true)
  returning * into o;
  for it in select * from jsonb_array_elements(coalesce(p_items, '[]')) loop
    if (it->>'qty')::int > 0 then
      insert into order_items (order_id, name, qty) values (o.id, left(it->>'name', 60), (it->>'qty')::int);
    end if;
  end loop;
  update orders set stage = 'at_station' where id = o.id returning * into o;
  return result(true, 'Walk-in ' || o.code || ' checked in.', o);
end $$;

-- Staff correct a weight that was typed wrong. Not once the bill is paid.
create or replace function public.station_set_weight(p_order uuid, p_weight numeric) returns jsonb
language plpgsql security definer set search_path = public as $$
declare o orders; bad text := weight_problem(p_weight);
begin
  if not is_staff() then raise exception 'Only station staff can change a weight.'; end if;
  select * into o from orders where id = p_order and station_id = my_station() for update;
  if not found then raise exception 'Order not found.'; end if;
  if bad is not null then return result(false, bad, o); end if;
  if o.stage in ('requested', 'pickup_assigned', 'cancelled') then return result(false, 'The crate hasn''t been collected yet.', o); end if;
  if exists (select 1 from order_bills where order_id = o.id and status = 'paid') then
    return result(false, 'This bill is already paid, so the weight can''t change.', o);
  end if;
  update orders set weight_kg = round(p_weight, 2) where id = o.id returning * into o;
  return result(true, 'Weight saved.', o);
end $$;

-- ---------------------------------------------------------------- paying a bill
-- Staff take the money for an order at the counter, or when a partner brings it in.
create or replace function public.staff_take_payment(p_order uuid, p_method text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare o orders; b order_bills;
begin
  if not is_staff() then raise exception 'Only station staff can record payments.'; end if;
  if p_method is null or p_method not in ('cash', 'upi', 'card') then return result(false, 'Choose cash, UPI or card.'); end if;
  select * into o from orders where id = p_order and station_id = my_station();
  if not found then raise exception 'Order not found.'; end if;
  select * into b from order_bills where order_id = o.id for update;
  if not found then return result(false, 'There is no bill yet. Enter the weight first.', o); end if;
  if b.status <> 'due' then return result(false, case b.status when 'paid' then 'This bill is already paid.' else 'There is nothing to pay on this order.' end, o); end if;
  insert into payments (customer_id, order_id, amount_inr, gst_inr, method, status)
  values (o.customer_id, o.id, b.total, b.gst, p_method, 'paid');
  update order_bills set status = 'paid', method = p_method, paid_at = now(), taken_by = auth.uid() where order_id = o.id;
  insert into notifications (user_id, order_id, body)
  values (o.customer_id, o.id, 'We received ₹' || tidy_number(b.total) || ' for ' || o.code || '. Thank you!');
  return result(true, '₹' || tidy_number(b.total) || ' received.', o);
end $$;

-- Customer starts an online payment for a bill. Returns the pending payment for the checkout function.
create or replace function public.start_order_payment(p_order uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me profiles; o orders; b order_bills; pay payments;
begin
  select * into me from profiles where id = auth.uid();
  select * into o from orders where id = p_order;
  if o.id is null or me.id is null or o.customer_id <> me.id then raise exception 'Order not found.'; end if;
  select * into b from order_bills where order_id = o.id;
  if not found or b.status <> 'due' then return jsonb_build_object('ok', false, 'message', 'There is nothing to pay on this order.'); end if;
  if not coalesce((select online_payments from station_settings where station_id = o.station_id), false) then
    return jsonb_build_object('ok', false, 'message', 'Online payment isn''t switched on yet. Pay in cash or UPI.');
  end if;
  insert into payments (customer_id, order_id, amount_inr, gst_inr, method, status)
  values (me.id, o.id, b.total, b.gst, 'online', 'pending') returning * into pay;
  return jsonb_build_object('ok', true, 'message', 'Payment started.', 'payment_id', pay.id, 'amount', pay.amount_inr,
                            'phone', me.phone, 'name', me.full_name, 'code', o.code);
end $$;

-- Called only by the payment webhook (service role) once Razorpay confirms. Safe to call twice.
-- Handles plans, as before, and order bills.
create or replace function public.confirm_plan_payment(p_payment uuid, p_ref text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare pay payments; me profiles; st uuid; sub subscriptions; o orders; b order_bills;
begin
  select * into pay from payments where id = p_payment for update;
  if not found then return jsonb_build_object('ok', false, 'message', 'Payment not found.'); end if;
  if pay.status = 'paid' then return jsonb_build_object('ok', true, 'message', 'Already confirmed.'); end if;

  if pay.order_id is not null then
    update payments set status = 'paid', provider_ref = p_ref where id = pay.id;
    select * into o from orders where id = pay.order_id;
    select * into b from order_bills where order_id = pay.order_id for update;
    if b.status = 'due' and b.total = pay.amount_inr then
      update order_bills set status = 'paid', method = 'online', paid_at = now() where order_id = o.id;
      insert into notifications (user_id, order_id, body)
      values (o.customer_id, o.id, 'We received ₹' || tidy_number(pay.amount_inr) || ' for ' || o.code || '. Thank you!');
      return jsonb_build_object('ok', true, 'message', 'Bill paid.');
    end if;
    -- Paid already in cash, or the weight changed while they were paying: a person has to sort it out.
    insert into notifications (user_id, order_id, body, channels)
    select p.id, o.id, o.code || ': ₹' || tidy_number(pay.amount_inr) || ' was paid online, but the bill is '
           || case when b.status = 'due' then 'now ₹' || tidy_number(b.total) else 'already settled' end || '. Check it with the customer.', '{in_app}'
      from profiles p
     where p.role = 'staff' and p.staff_level in ('owner', 'manager') and p.station_id = o.station_id and p.active;
    return jsonb_build_object('ok', true, 'message', 'Paid, but it does not match the bill.');
  end if;

  select * into me from profiles where id = pay.customer_id;
  st := coalesce(me.station_id, (select id from stations where active order by created_at limit 1));
  if me.station_id is null then update profiles set station_id = st where id = me.id; end if;
  sub := grant_plan(pay.customer_id, st, pay.plan_code);
  update payments set status = 'paid', provider_ref = p_ref, subscription_id = sub.id where id = pay.id;
  return jsonb_build_object('ok', true, 'message', 'Plan started.');
end $$;

-- ---------------------------------------------------------------- the station hears about bookings
create or replace function public.on_order_for_station() returns trigger
language plpgsql security definer set search_path = public as $$
declare msg text;
begin
  if new.walk_in then return null; end if;
  if tg_op = 'INSERT' then
    msg := case when new.speed = 'express' then 'New Express pickup ' else 'New pickup ' end || new.code || ', '
           || to_char(new.pickup_date, 'FMDD Mon') || coalesce(' at ' || to_char(new.pickup_time, 'FMHH12:MI AM'), '') || ': ' || new.address;
  elsif new.stage = 'cancelled' and old.stage is distinct from 'cancelled' then
    msg := new.code || ' was cancelled.';
    if new.pickup_partner_id is not null then
      insert into notifications (user_id, order_id, body, channels)
      values (new.pickup_partner_id, null, 'Pickup ' || new.code || ' was cancelled. You don''t need to go.', '{in_app}');
    end if;
  else
    return null;
  end if;
  insert into notifications (user_id, order_id, body, channels)
  select p.id, new.id, msg, '{in_app}' from profiles p
   where p.role = 'staff' and p.station_id = new.station_id and p.active and p.id is distinct from auth.uid();
  return null;
end $$;
drop trigger if exists order_for_station on public.orders;
create trigger order_for_station after insert or update on public.orders
  for each row execute function public.on_order_for_station();

-- ---------------------------------------------------------------- phone alerts
-- One row per phone that is signed in and allows alerts.
create table if not exists public.push_tokens (
  token      text primary key,
  user_id    uuid not null references public.profiles on delete cascade,
  platform   text not null check (platform in ('android', 'ios')),
  updated_at timestamptz not null default now()
);
create index if not exists push_tokens_user_idx on public.push_tokens (user_id);
alter table public.push_tokens enable row level security;
revoke all on public.push_tokens from anon, authenticated;

create or replace function public.save_push_token(p_token text, p_platform text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or coalesce(length(p_token), 0) not between 20 and 4096 then raise exception 'Not a phone token.'; end if;
  insert into push_tokens (token, user_id, platform) values (p_token, auth.uid(), p_platform)
  on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform, updated_at = now();
end $$;

create or replace function public.drop_push_token(p_token text) returns void
language sql security definer set search_path = public as $$
  delete from push_tokens where token = p_token and user_id = auth.uid()
$$;

-- Where to send alerts, and the secret that proves the call came from this database.
create table if not exists public.push_config (
  id     boolean primary key default true check (id),
  url    text not null,
  secret text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')
);
alter table public.push_config enable row level security;
revoke all on public.push_config from anon, authenticated;
insert into public.push_config (url) values ('https://ziagdmjroqxtvcnybehj.supabase.co/functions/v1/send-push')
on conflict (id) do nothing;

do $$
begin
  create extension if not exists pg_net;
exception when others then
  raise notice 'pg_net is not available here, so phone alerts stay off: %', sqlerrm;
end $$;

-- Hand each new notification to the send-push function. A failure here must never stop an order.
create or replace function public.on_notification_push() returns trigger
language plpgsql security definer set search_path = public as $$
declare cfg push_config;
begin
  begin
    if exists (select 1 from push_tokens t join profiles p on p.id = t.user_id and p.active where t.user_id = new.user_id) then
      select * into cfg from push_config;
      if found then
        execute 'select net.http_post(url := $1, body := $2, headers := $3)'
          using cfg.url, jsonb_build_object('id', new.id), jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', cfg.secret);
      end if;
    end if;
  exception when others then
    raise warning 'phone alert not sent: %', sqlerrm;
  end;
  return null;
end $$;
drop trigger if exists notification_push on public.notifications;
create trigger notification_push after insert on public.notifications
  for each row execute function public.on_notification_push();

-- ---------------------------------------------------------------- access
do $$
declare f text;
begin
  foreach f in array array['station_set_weight(uuid, numeric)', 'staff_take_payment(uuid, text)', 'start_order_payment(uuid)',
                           'save_push_token(text, text)', 'drop_push_token(text)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  -- Internal: used by the functions and triggers above.
  foreach f in array array['make_bill(uuid)', 'on_order_weighed()', 'on_order_for_station()', 'on_notification_push()',
                           'tidy_number(numeric)', 'weight_problem(numeric)'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'order_bills') then
    alter publication supabase_realtime add table public.order_bills;
  end if;
end $$;
