-- Client feedback, 7 Dec 2026.
--   * Station master: the counter staff level is now called "Station master" in the apps (the
--     database value stays 'counter' so phones on older builds keep working). Whoever receives a
--     crate at the station becomes that order's station master, and the customer can call them
--     while the order is at the station or on its way back.
--   * Customer feedback and complaints on delivered orders, shown against the partners who
--     handled the order.
--   * Reports: customer-wise (plan, used, balance, renewal) and partner-wise (pending jobs,
--     pickups and deliveries by day or month, feedback).
--   * Live updates: make sure the tables the apps listen to are published to Supabase Realtime.

-- ---------------------------------------------------------------- station master on each order
alter table public.orders add column if not exists station_master_id uuid references public.profiles;

-- When a crate reaches the station (picked up or walk-in), the staff member who checks it in
-- becomes its station master, unless one is already set.
create or replace function public.on_order_at_station() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.stage = 'at_station' and old.stage is distinct from 'at_station' and new.station_master_id is null
     and is_staff() then
    new.station_master_id := auth.uid();
  end if;
  return new;
end $$;
drop trigger if exists order_at_station on public.orders;
create trigger order_at_station before update on public.orders
  for each row execute function public.on_order_at_station();

-- A staff member takes over an order as its station master (for example at a shift change).
create or replace function public.claim_station_master(p_order uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare o orders;
begin
  if not is_staff() then raise exception 'Only station staff can do this.'; end if;
  update orders set station_master_id = auth.uid()
   where id = p_order and station_id = my_station() returning * into o;
  if not found then raise exception 'Order not found.'; end if;
  return result(true, 'You are now the station master for ' || o.code || '. The customer sees your name and number.', o);
end $$;

-- The customer's contact at the station for one order: the station master's name and number,
-- or the station's own number if the station master hasn't added theirs. Only for the order's
-- customer, and only while the crate is at the station or on its way back.
create or replace function public.order_station_contact(p_order uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare o orders; m profiles; st stations;
begin
  select * into o from orders where id = p_order;
  if not found or o.customer_id is distinct from auth.uid() then return null; end if;
  if o.stage not in ('at_station', 'cleaning', 'cleaned', 'out_for_delivery') then return null; end if;
  select * into st from stations where id = o.station_id;
  select * into m from profiles where id = o.station_master_id and active;
  return jsonb_build_object(
    'name', coalesce(m.full_name, 'Station master'),
    'phone', coalesce(m.phone, st.phone),
    'station', st.name,
    'personal', m.phone is not null);
end $$;

-- Owners and managers add or fix a team member's mobile number (staff sign in with Google, so
-- the number isn't known until someone types it). Same access rules as switching someone off.
create or replace function public.set_member_phone(p_member uuid, p_phone text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m profiles;
begin
  select * into m from profiles where id = p_member and station_id = my_station() and role in ('partner', 'staff');
  if not found then raise exception 'Team member not found.'; end if;
  if not (m.id = auth.uid() or is_owner() or (is_manager() and (m.role = 'partner' or m.staff_level = 'counter'))) then
    raise exception 'You don''t have access to change this person.';
  end if;
  if p_phone is null or p_phone !~ '^\+91[6-9][0-9]{9}$' then
    return jsonb_build_object('ok', false, 'message', 'Enter a 10-digit Indian mobile number.');
  end if;
  if exists (select 1 from profiles where phone = p_phone and id <> m.id) then
    return jsonb_build_object('ok', false, 'message', 'That number is already on another YelloBox account.');
  end if;
  update profiles set phone = p_phone where id = m.id;
  return jsonb_build_object('ok', true, 'message', 'Number saved.');
end $$;

-- ---------------------------------------------------------------- feedback and complaints
create table if not exists public.feedback (
  id           uuid primary key default gen_random_uuid(),
  order_id     uuid not null unique references public.orders on delete cascade,
  customer_id  uuid not null references public.profiles,
  station_id   uuid not null references public.stations,
  rating       int not null check (rating between 1 and 5),
  about        text not null default 'overall' check (about in ('overall', 'pickup', 'delivery', 'station')),
  complaint    boolean not null default false,
  comment      text,
  resolved_at  timestamptz,
  resolved_by  uuid references public.profiles,
  created_at   timestamptz not null default now()
);
create index if not exists feedback_station_idx on public.feedback (station_id, created_at desc);
alter table public.feedback enable row level security;

drop policy if exists feedback_own on public.feedback;
create policy feedback_own on public.feedback for select to authenticated using (customer_id = auth.uid());
drop policy if exists feedback_staff on public.feedback;
create policy feedback_staff on public.feedback for select to authenticated
  using (public.is_staff() and station_id = public.my_station());
-- Written only through give_feedback and resolve_feedback.

-- The customer rates a delivered order once, and can change it later. A rating of 1 or 2, or
-- anything marked as a complaint, tells the station's owners and managers straight away.
create or replace function public.give_feedback(p_order uuid, p_rating int, p_comment text default null,
                                                p_complaint boolean default false, p_about text default 'overall') returns jsonb
language plpgsql security definer set search_path = public as $$
declare o orders; f feedback; is_complaint boolean := coalesce(p_complaint, false) or p_rating <= 2;
begin
  select * into o from orders where id = p_order;
  if not found or o.customer_id is distinct from auth.uid() then raise exception 'Order not found.'; end if;
  if o.stage <> 'delivered' then
    return jsonb_build_object('ok', false, 'message', 'You can rate an order once it is delivered. For anything urgent, call the station.');
  end if;
  if p_rating is null or p_rating not between 1 and 5 then
    return jsonb_build_object('ok', false, 'message', 'Choose 1 to 5 stars.');
  end if;
  if coalesce(p_about, 'overall') not in ('overall', 'pickup', 'delivery', 'station') then
    return jsonb_build_object('ok', false, 'message', 'Choose what the feedback is about.');
  end if;
  if is_complaint and coalesce(trim(p_comment), '') = '' then
    return jsonb_build_object('ok', false, 'message', 'Tell us what went wrong so we can fix it.');
  end if;
  insert into feedback (order_id, customer_id, station_id, rating, about, complaint, comment)
  values (o.id, o.customer_id, o.station_id, p_rating, coalesce(p_about, 'overall'), is_complaint, nullif(trim(p_comment), ''))
  on conflict (order_id) do update
     set rating = excluded.rating, about = excluded.about, complaint = excluded.complaint,
         comment = excluded.comment, created_at = now(), resolved_at = null, resolved_by = null
  returning * into f;
  if is_complaint then
    insert into notifications (user_id, order_id, body, channels)
    select p.id, o.id, 'Complaint on ' || o.code || ' (' || p_rating || '/5): ' || left(coalesce(f.comment, ''), 120), '{in_app}'
      from profiles p
     where p.role = 'staff' and p.staff_level in ('owner', 'manager') and p.station_id = o.station_id and p.active;
  end if;
  return jsonb_build_object('ok', true, 'message',
    case when is_complaint then 'Sorry about this. The station has your complaint and will call you.' else 'Thank you for your feedback!' end);
end $$;

-- Owners and managers mark a complaint as dealt with.
create or replace function public.resolve_feedback(p_feedback uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not is_manager() then raise exception 'Only an owner or manager can close a complaint.'; end if;
  update feedback set resolved_at = now(), resolved_by = auth.uid()
   where id = p_feedback and station_id = my_station() and resolved_at is null;
  if not found then return jsonb_build_object('ok', false, 'message', 'Nothing to close.'); end if;
  return jsonb_build_object('ok', true, 'message', 'Marked as dealt with.');
end $$;

-- ---------------------------------------------------------------- customer-wise report
-- One row per customer whose latest plan is running or ended in the last 60 days:
-- plan, first subscribed, current period, pickups and kg used in it, days and kg left, renewal day.
create or replace function public.customer_plan_report() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare st uuid := my_station(); r jsonb;
begin
  if not is_manager() then raise exception 'Only the owner and managers can see reports.'; end if;
  with latest as (
    select distinct on (s.customer_id) s.*
      from subscriptions s
     where s.station_id = st and s.status in ('active', 'paused', 'expired')
       and s.starts_on <= today_ist()
     order by s.customer_id, s.ends_on desc
  ), queued as (  -- plans bought in advance that start after the current one
    select customer_id, max(ends_on) as last_end
      from subscriptions where station_id = st and status in ('active', 'paused') and starts_on > today_ist()
     group by customer_id
  ), rows as (
    select l.customer_id, p.full_name, p.phone, p.email,
           pl.name as plan, pl.kg_per_day,
           (select min(starts_on) from subscriptions x where x.customer_id = l.customer_id and x.station_id = st) as first_subscribed,
           l.starts_on, l.ends_on,
           q.last_end as renewed_until,
           greatest(0, l.ends_on - today_ist() + 1) as days_left,
           (l.ends_on - l.starts_on + 1) as days_total,
           (select count(*) from orders o where o.customer_id = l.customer_id and o.stage <> 'cancelled'
               and o.pickup_date between l.starts_on and least(l.ends_on, today_ist())) as pickups,
           (select coalesce(sum(coalesce(o.weight_kg, o.est_kg, 0)), 0) from orders o
              join services sv on sv.station_id = o.station_id and sv.code = o.service and sv.in_plan
             where o.customer_id = l.customer_id and o.stage <> 'cancelled'
               and o.pickup_date between l.starts_on and least(l.ends_on, today_ist())) as kg_used
      from latest l
      join profiles p on p.id = l.customer_id
      join plans pl on pl.code = l.plan_code
      left join queued q on q.customer_id = l.customer_id
     where l.ends_on >= today_ist() - 60
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'customer_id', customer_id, 'name', full_name, 'phone', phone, 'email', email,
           'plan', plan, 'kg_per_day', kg_per_day, 'first_subscribed', first_subscribed,
           'starts_on', starts_on, 'ends_on', ends_on, 'renew_on', ends_on + 1, 'renewed_until', renewed_until,
           'days_left', days_left, 'days_total', days_total, 'pickups', pickups, 'kg_used', kg_used,
           'kg_allowed', kg_per_day * days_total, 'kg_left', greatest(0, kg_per_day * days_left),
           'status', case when renewed_until is not null then 'renewed'
                          when ends_on < today_ist() then 'ended'
                          when ends_on - today_ist() < 5 then 'ending'
                          else 'active' end)
         order by (renewed_until is not null), ends_on), '[]'::jsonb)
    into r from rows;
  return r;
end $$;

-- ---------------------------------------------------------------- partner-wise report
-- For each partner at the station: jobs waiting now, pickups and deliveries done in the period
-- (by day or by month, India time), and customer feedback on the orders they handled.
create or replace function public.partner_report(p_from date, p_to date, p_group text default 'day') returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare st uuid := my_station(); g text := case when p_group = 'month' then 'month' else 'day' end; r jsonb;
begin
  if not is_manager() then raise exception 'Only the owner and managers can see reports.'; end if;
  with done as (   -- one row per pickup or delivery a partner completed
    select o.pickup_partner_id as partner_id, 'pickup' as leg, (e.at at time zone 'Asia/Kolkata')::date as day
      from order_events e join orders o on o.id = e.order_id
     where e.stage = 'collected' and o.station_id = st and o.pickup_partner_id is not null
    union all
    select o.delivery_partner_id, 'delivery', (e.at at time zone 'Asia/Kolkata')::date
      from order_events e join orders o on o.id = e.order_id
     where e.stage = 'delivered' and not o.walk_in and o.station_id = st and o.delivery_partner_id is not null
  ), fb as (
    select f.*, o.code, o.pickup_partner_id, o.delivery_partner_id, c.full_name as customer
      from feedback f join orders o on o.id = f.order_id left join profiles c on c.id = f.customer_id
     where f.station_id = st and (f.created_at at time zone 'Asia/Kolkata')::date between p_from and p_to
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'partner_id', p.id, 'name', coalesce(p.full_name, p.email, p.phone), 'phone', p.phone, 'active', p.active,
    'pending_pickups', (select count(*) from orders o where o.pickup_partner_id = p.id and o.stage = 'pickup_assigned'),
    'to_station',      (select count(*) from orders o where o.pickup_partner_id = p.id and o.stage = 'collected'),
    'pending_deliveries', (select count(*) from orders o where o.delivery_partner_id = p.id and o.stage = 'out_for_delivery'),
    'pickups',    (select count(*) from done d where d.partner_id = p.id and d.leg = 'pickup' and d.day between p_from and p_to),
    'deliveries', (select count(*) from done d where d.partner_id = p.id and d.leg = 'delivery' and d.day between p_from and p_to),
    'periods', coalesce((select jsonb_agg(jsonb_build_object('period', period, 'pickups', pk, 'deliveries', dl) order by period desc)
                  from (select to_char(date_trunc(g, d.day), case when g = 'month' then 'YYYY-MM' else 'YYYY-MM-DD' end) as period,
                               count(*) filter (where d.leg = 'pickup') as pk, count(*) filter (where d.leg = 'delivery') as dl
                          from done d where d.partner_id = p.id and d.day between p_from and p_to
                         group by 1) x), '[]'::jsonb),
    'rating', (select round(avg(rating), 1) from fb where p.id in (fb.pickup_partner_id, fb.delivery_partner_id)),
    'ratings', (select count(*) from fb where p.id in (fb.pickup_partner_id, fb.delivery_partner_id)),
    'complaints', (select count(*) from fb where fb.complaint and p.id in (fb.pickup_partner_id, fb.delivery_partner_id)),
    'feedback', coalesce((select jsonb_agg(jsonb_build_object(
                    'id', fb.id, 'code', fb.code, 'customer', fb.customer, 'rating', fb.rating, 'about', fb.about,
                    'complaint', fb.complaint, 'comment', fb.comment, 'at', fb.created_at, 'resolved', fb.resolved_at is not null,
                    'leg', case when p.id = fb.pickup_partner_id and p.id = fb.delivery_partner_id then 'both'
                                when p.id = fb.pickup_partner_id then 'pickup' else 'delivery' end)
                  order by fb.complaint desc, fb.created_at desc)
                  from fb where p.id in (fb.pickup_partner_id, fb.delivery_partner_id)
                    and (fb.complaint or fb.comment is not null)), '[]'::jsonb))
    order by p.active desc, p.full_name), '[]'::jsonb)
    into r
    from profiles p where p.role = 'partner' and p.station_id = st;
  return r;
end $$;

-- ---------------------------------------------------------------- access
do $$
declare f text;
begin
  foreach f in array array['claim_station_master(uuid)', 'set_member_phone(uuid, text)', 'order_station_contact(uuid)',
                           'give_feedback(uuid, int, text, boolean, text)', 'resolve_feedback(uuid)',
                           'customer_plan_report()', 'partner_report(date, date, text)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  revoke execute on function public.on_order_at_station() from public, anon, authenticated;
end $$;
grant select on public.feedback to authenticated;

-- ---------------------------------------------------------------- live updates
-- The apps listen for changes to these tables. Add any that aren't published yet.
do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['orders', 'notifications', 'partner_locations', 'feedback'] loop
      if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;
