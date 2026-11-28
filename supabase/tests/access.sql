-- @setup users
reset role;
insert into public.team_invites (phone, role, staff_level, station_id, full_name) values ('+919800000001','staff','owner','00000000-0000-4000-8000-000000000001','Owner');
insert into public.team_invites (phone, role, station_id, full_name) values ('+919800000002','partner','00000000-0000-4000-8000-000000000001','Ravi');
insert into auth.users (id, phone) values ('00000000-0000-0000-0000-00000000000a','919800000001'),('00000000-0000-0000-0000-00000000000b','919800000002'),('00000000-0000-0000-0000-00000000000c','919800000003'),('00000000-0000-0000-0000-00000000000d','919800000004');
insert into auth.users (id, is_anonymous) values ('00000000-0000-0000-0000-00000000000e', true);
select phone, role, staff_level from public.profiles order by phone nulls last;
-- @customer books a pickup
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000c',true);
insert into public.orders (station_id, customer_id, service, pickup_date, slot, address) values ('00000000-0000-4000-8000-000000000001','00000000-0000-0000-0000-00000000000c','everyday', current_date + 1, 'morning', '12 Main Rd');
select code, stage from public.orders;
select count(*) as my_notes from public.notifications;
-- @another customer sees no orders
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000d',true);
select count(*) as visible from public.orders;
-- @customer books for someone else EXPECT FAIL
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000d',true);
insert into public.orders (station_id, customer_id, service, pickup_date, slot, address) values ('00000000-0000-4000-8000-000000000001','00000000-0000-0000-0000-00000000000c','everyday', current_date + 1, 'morning', 'x');
-- @customer makes self staff EXPECT FAIL
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000c',true);
update public.profiles set role = 'staff' where id = auth.uid();
-- @customer edits own address
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000c',true);
update public.profiles set address = 'New addr' where id = auth.uid() returning address;
-- @customer moves own order stage (should change nothing)
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000c',true);
update public.orders set stage = 'delivered' returning code;
-- @partner sees no unassigned orders
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000b',true);
select count(*) as visible from public.orders;
-- @owner assigns pickup partner
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',true);
update public.orders set stage = 'pickup_assigned', pickup_partner_id = '00000000-0000-0000-0000-00000000000b' returning code, stage;
select count(*) as customers_visible from public.profiles;
-- @partner now sees the job and the customer
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000b',true);
select o.code, p.address from public.orders o join public.profiles p on p.id = o.customer_id;
-- @customer sees stage history and notifications
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000c',true);
select stage from public.order_events order by at;
select body from public.notifications;
-- @guest sees plans
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000e',true);
select (select role from public.profiles where id = auth.uid()) as role, count(*) as plans from public.plans;
-- @owner invites a counter staff member, partner cannot
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',true);
insert into public.team_invites (phone, role, staff_level, station_id) values ('+919800000009','staff','counter','00000000-0000-4000-8000-000000000001');
select count(*) from public.team_invites;
-- @partner invites self as owner EXPECT FAIL
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000b',true);
insert into public.team_invites (phone, role, staff_level, station_id) values ('+919800000005','staff','owner','00000000-0000-4000-8000-000000000001');
-- @anon reads nothing
set role anon;
select count(*) as orders from public.orders;
