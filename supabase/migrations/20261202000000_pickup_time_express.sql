-- Customers pick an exact pickup time and Regular or Express return.
--   Regular: back 2 to 3 hours after pickup, no extra charge.
--   Express: back within the hour, for a fee (Rs 20 to start; the owner can change it).

-- result() has a default of the orders row type, which blocks adding columns; recreate it around the change.
drop function if exists public.result(boolean, text, public.orders);
alter table public.orders add column if not exists pickup_time time;
alter table public.orders add column if not exists speed text not null default 'regular';
alter table public.orders drop constraint if exists orders_speed_check;
alter table public.orders add constraint orders_speed_check check (speed in ('regular', 'express'));
alter table public.orders add column if not exists express_fee numeric(8,2) not null default 0;
create or replace function public.result(ok boolean, message text, o public.orders default null) returns jsonb
language sql immutable set search_path = public as $$
  select jsonb_build_object('ok', ok, 'message', message, 'order', to_jsonb(o))
$$;

alter table public.station_settings add column if not exists express_fee numeric(8,2) not null default 20;
alter table public.station_settings add column if not exists express_minutes int not null default 60;
alter table public.station_settings add column if not exists open_time time not null default '07:00';
alter table public.station_settings add column if not exists close_time time not null default '19:00';
alter table public.station_settings alter column turnaround_min_hours set default 2;
alter table public.station_settings alter column turnaround_max_hours set default 3;
update public.station_settings set turnaround_min_hours = 2, turnaround_max_hours = 3
 where turnaround_min_hours = 3 and turnaround_max_hours = 5;

drop function if exists public.book_order(service_code, date, pickup_slot, text, jsonb, int, boolean, text, numeric);

create or replace function public.book_order(
  p_service service_code, p_date date, p_slot pickup_slot, p_address text,
  p_items jsonb default '[]', p_crates int default 1, p_fragile boolean default false,
  p_fragile_note text default null, p_est_kg numeric default null,
  p_time time default null, p_speed text default 'regular'
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me profiles;
  st uuid;
  s station_settings;
  o orders;
  it jsonb;
  slot pickup_slot := p_slot;
begin
  select * into me from profiles where id = auth.uid();
  if not found or me.role not in ('customer', 'guest') or not me.active then
    raise exception 'Only customers can book a pickup.';
  end if;
  st := coalesce(me.station_id, (select id from stations where active order by created_at limit 1));
  select * into s from station_settings where station_id = st;
  if p_date < today_ist() or p_date > today_ist() + 14 then
    return result(false, 'Choose a day in the next two weeks.');
  end if;
  if exists (select 1 from closures where station_id = st and day = p_date) then
    return result(false, 'The station is closed that day. Choose another day.');
  end if;
  if p_time is not null then
    if p_time < coalesce(s.open_time, '07:00') or p_time > coalesce(s.close_time, '19:00') then
      return result(false, 'Choose a time between ' || to_char(coalesce(s.open_time, '07:00'), 'FMHH12:MI AM')
                           || ' and ' || to_char(coalesce(s.close_time, '19:00'), 'FMHH12:MI AM') || '.');
    end if;
    if p_date = today_ist() and p_time < (now() at time zone 'Asia/Kolkata')::time then
      return result(false, 'That time has passed. Choose a later time.');
    end if;
    slot := case when p_time < '14:00' then 'morning' else 'evening' end;
  end if;
  if coalesce(p_speed, 'regular') not in ('regular', 'express') then
    return result(false, 'Choose Regular or Express.');
  end if;
  if coalesce(trim(p_address), '') = '' then
    return result(false, 'Add the pickup address.');
  end if;
  if p_crates not between 1 and 4 then
    return result(false, 'Choose 1 to 4 crates.');
  end if;

  insert into orders (station_id, customer_id, service, pickup_date, slot, pickup_time, speed, express_fee,
                      crates, fragile, fragile_note, address, est_kg)
  values (st, me.id, p_service, p_date, slot, p_time, coalesce(p_speed, 'regular'),
          case when p_speed = 'express' then coalesce(s.express_fee, 20) else 0 end,
          p_crates, p_fragile, nullif(trim(p_fragile_note), ''), trim(p_address),
          case when p_est_kg > 0 then round(p_est_kg, 2) end)
  returning * into o;

  for it in select * from jsonb_array_elements(coalesce(p_items, '[]')) loop
    if (it->>'qty')::int > 0 then
      insert into order_items (order_id, name, qty) values (o.id, left(it->>'name', 60), (it->>'qty')::int);
    end if;
  end loop;

  update profiles set address = trim(p_address) where id = me.id and coalesce(address, '') = '';
  return result(true, case when o.speed = 'express' then 'Express pickup booked.' else 'Pickup booked.' end, o);
end $$;

revoke execute on function public.book_order(service_code, date, pickup_slot, text, jsonb, int, boolean, text, numeric, time, text) from public, anon;
grant execute on function public.book_order(service_code, date, pickup_slot, text, jsonb, int, boolean, text, numeric, time, text) to authenticated;

-- A clearer message when a seal code isn't valid: it can be typed as well as scanned.
create or replace function public.fix_seal(o public.orders, p_code text) returns text
language plpgsql security definer set search_path = public as $$
declare
  c text := clean_seal(p_code);
  s seals;
begin
  if c !~ '^[A-Z0-9-]{4,32}$' then
    raise exception 'That isn''t a YelloBox seal number. Scan the seal''s QR or type the number printed on it.';
  end if;
  select * into s from seals where seals.code = c for update;
  if found and (s.order_id is distinct from o.id or s.status <> 'issued') then
    raise exception 'Seal % is already used. Use a new seal.', c;
  end if;
  insert into seals (code, station_id, status, order_id) values (c, o.station_id, 'fixed', o.id)
  on conflict (code) do update set status = 'fixed', order_id = o.id;
  return c;
end $$;
revoke execute on function public.fix_seal(public.orders, text) from public, anon, authenticated;

-- ---------------------------------------------------------------- customers added by staff
-- Staff can add a customer by mobile number (phone call, walk-in). This creates their sign-in
-- account, so when they later sign in with that number they see their orders and plan.
create or replace function public.ensure_customer(p_phone text, p_name text, p_address text, p_station uuid) returns public.profiles
language plpgsql security definer set search_path = public, auth as $$
declare p profiles; uid uuid; digits text := ltrim(p_phone, '+');
begin
  select * into p from profiles where phone = p_phone;
  if found then
    if p.role not in ('customer', 'guest') then
      raise exception 'That number belongs to a YelloBox team member.';
    end if;
    update profiles set full_name = coalesce(nullif(trim(p_name), ''), full_name),
                        address = coalesce(nullif(trim(p_address), ''), address),
                        station_id = coalesce(station_id, p_station)
     where id = p.id returning * into p;
    return p;
  end if;
  uid := gen_random_uuid();
  insert into auth.users (id, instance_id, aud, role, phone, raw_app_meta_data, raw_user_meta_data, is_anonymous,
                          created_at, updated_at, confirmation_token, recovery_token, email_change_token_new,
                          email_change, phone_change, phone_change_token, email_change_token_current, reauthentication_token)
  values (uid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', digits,
          '{"provider":"phone","providers":["phone"]}', '{}', false, now(), now(), '', '', '', '', '', '', '', '');
  insert into auth.identities (provider_id, user_id, identity_data, provider, created_at, updated_at)
  values (uid::text, uid, jsonb_build_object('sub', uid::text, 'phone', digits), 'phone', now(), now());
  update profiles set full_name = nullif(trim(p_name), ''), address = nullif(trim(p_address), ''), station_id = p_station
   where id = uid returning * into p;
  return p;
end $$;

create or replace function public.staff_add_customer(p_phone text, p_name text, p_address text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare p profiles;
begin
  if not is_staff() then raise exception 'Only station staff can add customers.'; end if;
  if p_phone !~ '^\+91[6-9][0-9]{9}$' then return jsonb_build_object('ok', false, 'message', 'Enter a 10-digit Indian mobile number.'); end if;
  if coalesce(trim(p_name), '') = '' then return jsonb_build_object('ok', false, 'message', 'Add the customer''s name.'); end if;
  if exists (select 1 from profiles where phone = p_phone and role in ('partner', 'staff')) then
    return jsonb_build_object('ok', false, 'message', 'That number belongs to a YelloBox team member.');
  end if;
  p := ensure_customer(p_phone, p_name, p_address, my_station());
  return jsonb_build_object('ok', true, 'message', coalesce(p.full_name, 'Customer') || ' is added. They can sign in to the YelloBox app with this number.', 'id', p.id);
end $$;

-- ---------------------------------------------------------------- walk-in counter
-- A customer brings utensils to the counter. The order starts at the station; staff photograph,
-- note damage, wash, then hand back over the counter with a new seal.
create or replace function public.station_walk_in(
  p_phone text, p_name text, p_service service_code, p_items jsonb default '[]',
  p_weight numeric default null, p_crates int default 1, p_fragile boolean default false,
  p_fragile_note text default null, p_speed text default 'regular'
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c profiles; s station_settings; o orders; it jsonb; nowt time := (now() at time zone 'Asia/Kolkata')::time;
begin
  if not is_staff() then raise exception 'Only station staff can take walk-ins.'; end if;
  if p_phone !~ '^\+91[6-9][0-9]{9}$' then return result(false, 'Enter the customer''s 10-digit mobile number.'); end if;
  if p_crates not between 1 and 4 then return result(false, 'Choose 1 to 4 crates.'); end if;
  if coalesce(p_speed, 'regular') not in ('regular', 'express') then return result(false, 'Choose Regular or Express.'); end if;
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
          p_crates, p_fragile, nullif(trim(p_fragile_note), ''), 'Walk-in at the station',
          case when p_weight > 0 then round(p_weight, 2) end, true)
  returning * into o;
  for it in select * from jsonb_array_elements(coalesce(p_items, '[]')) loop
    if (it->>'qty')::int > 0 then
      insert into order_items (order_id, name, qty) values (o.id, left(it->>'name', 60), (it->>'qty')::int);
    end if;
  end loop;
  update orders set stage = 'at_station' where id = o.id returning * into o;
  return result(true, 'Walk-in ' || o.code || ' checked in.', o);
end $$;

-- Hand a clean walk-in order back over the counter, sealed.
create or replace function public.station_hand_back(p_order uuid, p_seal text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare o orders; c text;
begin
  if not is_staff() then raise exception 'Only station staff can hand back orders.'; end if;
  select * into o from orders where id = p_order and station_id = my_station() for update;
  if not found then raise exception 'Order not found.'; end if;
  if not o.walk_in then return result(false, 'This order goes back by delivery partner.', o); end if;
  if o.stage <> 'cleaned' then return result(false, 'Finish washing before handing back.', o); end if;
  c := fix_seal(o, p_seal);
  update seals set status = 'verified' where code = c;
  update orders set delivery_seal = c, stage = 'delivered' where id = o.id returning * into o;
  return result(true, 'Sealed with ' || c || ' and handed back.', o);
end $$;

do $$
declare f text;
begin
  foreach f in array array['staff_add_customer(text, text, text)',
                           'station_walk_in(text, text, service_code, jsonb, numeric, int, boolean, text, text)',
                           'station_hand_back(uuid, text)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  revoke execute on function public.ensure_customer(text, text, text, uuid) from public, anon, authenticated;
end $$;
