-- YelloBox phase 2: the order flow.
-- Customers and partners never edit orders directly. They call these functions, which check
-- who is calling, that the order is at the right stage, and that the seal matches.
-- Each function returns {ok, message}. ok = false means nothing moved and message says why;
-- a seal mismatch also flags the order so the station sees it.

-- Role checks never return null, so "if not is_staff()" is safe for people with no profile or level.
create or replace function public.is_staff() returns boolean
language sql stable as $$ select coalesce(public.my_role() = 'staff', false) $$;
create or replace function public.is_manager() returns boolean
language sql stable as $$ select coalesce(public.my_level() in ('owner', 'manager'), false) $$;
create or replace function public.is_owner() returns boolean
language sql stable as $$ select coalesce(public.my_level() = 'owner', false) $$;

-- Seal codes come from QR stickers printed "YBSEAL:<code>". Accept either form.
create or replace function public.clean_seal(code text) returns text
language sql immutable as $$
  select upper(regexp_replace(regexp_replace(coalesce(code, ''), '^\s*YBSEAL:', '', 'i'), '\s', '', 'g'))
$$;

create or replace function public.today_ist() returns date
language sql stable as $$ select (now() at time zone 'Asia/Kolkata')::date $$;

create or replace function public.result(ok boolean, message text, o public.orders default null) returns jsonb
language sql immutable as $$
  select jsonb_build_object('ok', ok, 'message', message, 'order', to_jsonb(o))
$$;

-- Fix a seal to an order. A seal can be used once.
create or replace function public.fix_seal(o public.orders, p_code text) returns text
language plpgsql security definer set search_path = public as $$
declare
  c text := clean_seal(p_code);
  s seals;
begin
  if c !~ '^[A-Z0-9-]{4,32}$' then
    raise exception 'That doesn''t look like a YelloBox seal. Scan the QR on the seal.';
  end if;
  select * into s from seals where seals.code = c for update;
  if found and (s.order_id is distinct from o.id or s.status <> 'issued') then
    raise exception 'Seal % is already used. Use a new seal.', c;
  end if;
  insert into seals (code, station_id, status, order_id) values (c, o.station_id, 'fixed', o.id)
  on conflict (code) do update set status = 'fixed', order_id = o.id;
  return c;
end $$;

-- ---------------------------------------------------------------- customer

create or replace function public.book_order(
  p_service service_code, p_date date, p_slot pickup_slot, p_address text,
  p_items jsonb default '[]', p_crates int default 1, p_fragile boolean default false,
  p_fragile_note text default null, p_est_kg numeric default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me profiles;
  st uuid;
  o orders;
  it jsonb;
begin
  select * into me from profiles where id = auth.uid();
  if not found or me.role not in ('customer', 'guest') or not me.active then
    raise exception 'Only customers can book a pickup.';
  end if;
  st := coalesce(me.station_id, (select id from stations where active order by created_at limit 1));
  if p_date < today_ist() or p_date > today_ist() + 14 then
    return result(false, 'Choose a day in the next two weeks.');
  end if;
  if exists (select 1 from closures where station_id = st and day = p_date) then
    return result(false, 'The station is closed that day. Choose another day.');
  end if;
  if coalesce(trim(p_address), '') = '' then
    return result(false, 'Add the pickup address.');
  end if;
  if p_crates not between 1 and 4 then
    return result(false, 'Choose 1 to 4 crates.');
  end if;

  insert into orders (station_id, customer_id, service, pickup_date, slot, crates, fragile, fragile_note, address, est_kg)
  values (st, me.id, p_service, p_date, p_slot, p_crates, p_fragile, nullif(trim(p_fragile_note), ''), trim(p_address),
          case when p_est_kg > 0 then round(p_est_kg, 2) end)
  returning * into o;

  for it in select * from jsonb_array_elements(coalesce(p_items, '[]')) loop
    if (it->>'qty')::int > 0 then
      insert into order_items (order_id, name, qty) values (o.id, left(it->>'name', 60), (it->>'qty')::int);
    end if;
  end loop;

  update profiles set address = trim(p_address) where id = me.id and coalesce(address, '') = '';
  return result(true, 'Pickup booked.', o);
end $$;

create or replace function public.cancel_order(p_order uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare o orders;
begin
  select * into o from orders where id = p_order for update;
  if not found or o.customer_id <> auth.uid() then raise exception 'Order not found.'; end if;
  if o.stage not in ('requested', 'pickup_assigned') then
    return result(false, 'This order has already been collected, so it can''t be cancelled here. Call the station.', o);
  end if;
  update orders set stage = 'cancelled' where id = o.id returning * into o;
  return result(true, 'Order cancelled.', o);
end $$;

-- The customer confirms they have seen a damage note recorded at pickup.
create or replace function public.acknowledge_damage(p_report uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  update damage_reports d set customer_approved_at = now()
   where d.id = p_report and d.customer_approved_at is null
     and exists (select 1 from orders o where o.id = d.order_id and o.customer_id = auth.uid());
  if not found then return result(false, 'Nothing to confirm.'); end if;
  return result(true, 'Thanks for confirming.');
end $$;

-- ---------------------------------------------------------------- station

create or replace function public.assign_partner(p_order uuid, p_partner uuid, p_leg text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare o orders;
begin
  if not is_staff() then raise exception 'Only station staff can assign partners.'; end if;
  select * into o from orders where id = p_order and station_id = my_station() for update;
  if not found then raise exception 'Order not found.'; end if;
  if not exists (select 1 from profiles where id = p_partner and role = 'partner' and active and station_id = o.station_id) then
    return result(false, 'That partner isn''t active at this station.', o);
  end if;
  if p_leg = 'pickup' then
    if o.stage not in ('requested', 'pickup_assigned') then
      return result(false, 'The pickup has already happened.', o);
    end if;
    update orders set pickup_partner_id = p_partner, stage = 'pickup_assigned' where id = o.id returning * into o;
  elsif p_leg = 'delivery' then
    if o.stage not in ('at_station', 'cleaning', 'cleaned', 'out_for_delivery') then
      return result(false, 'Delivery can be assigned once the crate is at the station.', o);
    end if;
    update orders set delivery_partner_id = p_partner where id = o.id returning * into o;
  else
    raise exception 'Unknown leg %', p_leg;
  end if;
  return result(true, 'Partner assigned.', o);
end $$;

-- Crate arrives: the seal scanned at the station must be the seal fixed at pickup.
create or replace function public.station_receive(p_order uuid, p_seal text, p_weight numeric default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare o orders; c text := clean_seal(p_seal);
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
  update seals set status = 'verified' where code = c;
  update orders set stage = 'at_station', weight_kg = coalesce(nullif(p_weight, 0), weight_kg) where id = o.id returning * into o;
  return result(true, 'Seal matches. Crate received.', o);
end $$;

-- Washing steps, in order only.
create or replace function public.station_advance(p_order uuid, p_stage order_stage) returns jsonb
language plpgsql security definer set search_path = public as $$
declare o orders;
begin
  if not is_staff() then raise exception 'Only station staff can update washing.'; end if;
  select * into o from orders where id = p_order and station_id = my_station() for update;
  if not found then raise exception 'Order not found.'; end if;
  if not ((o.stage = 'at_station' and p_stage = 'cleaning') or (o.stage = 'cleaning' and p_stage = 'cleaned')) then
    return result(false, 'That step isn''t next for this order.', o);
  end if;
  update orders set stage = p_stage where id = o.id returning * into o;
  return result(true, 'Updated.', o);
end $$;

-- Pack with a new seal and send out.
create or replace function public.station_dispatch(p_order uuid, p_seal text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare o orders; c text;
begin
  if not is_staff() then raise exception 'Only station staff can send out orders.'; end if;
  select * into o from orders where id = p_order and station_id = my_station() for update;
  if not found then raise exception 'Order not found.'; end if;
  if o.stage <> 'cleaned' then return result(false, 'Finish washing before packing.', o); end if;
  if o.delivery_partner_id is null then return result(false, 'Assign a delivery partner first.', o); end if;
  c := fix_seal(o, p_seal);
  update orders set delivery_seal = c, stage = 'out_for_delivery' where id = o.id returning * into o;
  return result(true, 'Packed with seal ' || c || ' and sent out.', o);
end $$;

-- Staff can clear a flag once they have dealt with it.
create or replace function public.clear_flag(p_order uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare o orders;
begin
  if not is_manager() then raise exception 'Only an owner or manager can clear a flag.'; end if;
  update orders set flag = null where id = p_order and station_id = my_station() returning * into o;
  return result(found, case when found then 'Flag cleared.' else 'Order not found.' end, o);
end $$;

-- Switch a team member off or back on. Managers may do this for partners and counter staff.
-- (Profiles only allow people to edit their own name and address directly.)
create or replace function public.set_member_active(p_member uuid, p_active boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m profiles;
begin
  select * into m from profiles where id = p_member and station_id = my_station() and role in ('partner', 'staff');
  if not found then raise exception 'Team member not found.'; end if;
  if m.id = auth.uid() then return result(false, 'You can''t switch yourself off.'); end if;
  if not (is_owner() or (is_manager() and (m.role = 'partner' or m.staff_level = 'counter'))) then
    raise exception 'You don''t have access to change this person.';
  end if;
  update profiles set active = p_active where id = m.id;
  return result(true, case when p_active then 'Switched on.' else 'Switched off. They can no longer sign in.' end);
end $$;

-- ---------------------------------------------------------------- partner

-- At the door: photos taken, crate sealed. At least one live pickup photo is required.
create or replace function public.partner_collect(p_order uuid, p_seal text, p_weight numeric default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare o orders; c text;
begin
  select * into o from orders where id = p_order for update;
  if not found or o.pickup_partner_id is distinct from auth.uid() then raise exception 'This pickup isn''t assigned to you.'; end if;
  if o.stage <> 'pickup_assigned' then return result(false, 'This pickup is already done.', o); end if;
  if not exists (select 1 from photos where order_id = o.id and kind = 'pickup') then
    return result(false, 'Take at least one photo of the utensils before sealing.', o);
  end if;
  c := fix_seal(o, p_seal);
  update orders set pickup_seal = c, stage = 'collected', weight_kg = coalesce(nullif(p_weight, 0), weight_kg)
   where id = o.id returning * into o;
  return result(true, 'Sealed with ' || c || '. Take the crate to the station.', o);
end $$;

-- At the door again: the customer's crate seal must be the one fixed at the station.
create or replace function public.partner_deliver(p_order uuid, p_seal text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare o orders; c text := clean_seal(p_seal);
begin
  select * into o from orders where id = p_order for update;
  if not found or o.delivery_partner_id is distinct from auth.uid() then raise exception 'This delivery isn''t assigned to you.'; end if;
  if o.stage <> 'out_for_delivery' then return result(false, 'This delivery is already done.', o); end if;
  if c is distinct from o.delivery_seal then
    update orders set flag = 'Seal mismatch at delivery: expected ' || o.delivery_seal || ', scanned ' || c where id = o.id returning * into o;
    update seals set status = 'broken' where code = o.delivery_seal;
    return result(false, 'Seal does not match. Don''t hand over. Call the station.', o);
  end if;
  if not exists (select 1 from photos where order_id = o.id and kind = 'delivery') then
    return result(false, 'Take a photo of the sealed crate at the door first.', o);
  end if;
  update seals set status = 'verified' where code = c;
  update orders set stage = 'delivered' where id = o.id returning * into o;
  update partner_locations set order_id = null where partner_id = auth.uid() and order_id = o.id;
  return result(true, 'Delivered. Seal verified.', o);
end $$;

-- ---------------------------------------------------------------- who may call what

do $$
declare f text;
begin
  foreach f in array array[
    'book_order(service_code, date, pickup_slot, text, jsonb, int, boolean, text, numeric)',
    'cancel_order(uuid)', 'acknowledge_damage(uuid)', 'assign_partner(uuid, uuid, text)',
    'station_receive(uuid, text, numeric)', 'station_advance(uuid, order_stage)',
    'station_dispatch(uuid, text)', 'clear_flag(uuid)', 'partner_collect(uuid, text, numeric)',
    'partner_deliver(uuid, text)', 'set_member_active(uuid, boolean)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  -- Internal helper: only the functions above use it.
  revoke execute on function public.fix_seal(public.orders, text) from public, anon, authenticated;
end $$;

-- Customers book through book_order only, so items and checks always go together.
drop policy if exists orders_customer_insert on public.orders;
drop policy if exists items_customer_insert on public.order_items;

-- ---------------------------------------------------------------- evidence photos
-- Files live at evidence/<order id>/<file>. The team uploads; anyone who can see the order can view.
do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'objects') then
    execute $p$
      create policy evidence_upload on storage.objects for insert to authenticated
        with check (bucket_id = 'evidence' and public.my_role() in ('partner', 'staff')
                    and public.can_see_order(((storage.foldername(name))[1])::uuid))
    $p$;
    execute $p$
      create policy evidence_view on storage.objects for select to authenticated
        using (bucket_id = 'evidence' and public.can_see_order(((storage.foldername(name))[1])::uuid))
    $p$;
  end if;
end $$;
