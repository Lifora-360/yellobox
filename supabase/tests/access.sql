-- @setup users
reset role;
insert into public.team_invites (phone, role, staff_level, station_id, full_name) values ('+919800000001','staff','owner','00000000-0000-4000-8000-000000000001','Owner');
insert into public.team_invites (phone, role, station_id, full_name) values ('+919800000002','partner','00000000-0000-4000-8000-000000000001','Ravi');
insert into auth.users (id, phone) values ('00000000-0000-0000-0000-00000000000a','919800000001'),('00000000-0000-0000-0000-00000000000b','919800000002'),('00000000-0000-0000-0000-00000000000c','919800000003'),('00000000-0000-0000-0000-00000000000d','919800000004');
insert into auth.users (id, is_anonymous) values ('00000000-0000-0000-0000-00000000000e', true);
select phone, role, staff_level from public.profiles order by phone nulls last;
insert into public.closures (station_id, day, name) values ('00000000-0000-4000-8000-000000000001', public.today_ist() + 3, 'Test closure');
-- @customer books a pickup
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000c',true);
select public.book_order('everyday', public.today_ist() + 1, 'morning', '12 Main Rd', '[{"name":"Tumbler","qty":4}]', 1, false, null, 0.6)->>'ok' as booked;
select code, stage, est_kg from public.orders;
select name, qty from public.order_items;
select count(*) as my_notes from public.notifications;
-- @customer cannot book on a closure day
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000c',true);
select public.book_order('everyday', public.today_ist() + 3, 'morning', '12 Main Rd')->>'message' as msg;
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
select public.assign_partner((select id from public.orders limit 1), '00000000-0000-0000-0000-00000000000b', 'pickup')->>'message' as msg;
select code, stage from public.orders;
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
-- @partner cannot seal before taking a photo
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000b',true);
select public.partner_collect((select id from public.orders where code='YB-2050'), 'YBSEAL:P-1001')->>'message' as msg;
-- @partner photographs, records damage, seals
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000b',true);
insert into public.photos (order_id, kind, storage_path) select id, 'pickup', id || '/a.jpg' from public.orders where code='YB-2050';
insert into public.damage_reports (order_id, item, note) select id, 'Kadai', 'Handle loose' from public.orders where code='YB-2050';
select public.partner_collect((select id from public.orders where code='YB-2050'), 'YBSEAL:P-1001', 3.2)->>'message' as msg;
select stage, pickup_seal, weight_kg from public.orders where code='YB-2050';
-- @customer cannot cancel after collection, confirms damage
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000c',true);
select public.cancel_order((select id from public.orders where code='YB-2050'))->>'ok' as cancelled;
select public.acknowledge_damage((select id from public.damage_reports limit 1))->>'ok' as confirmed;
-- @partner cannot move a delivery stage EXPECT FAIL
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000b',true);
select public.station_advance((select id from public.orders where code='YB-2050'), 'cleaning');
-- @wrong seal at station flags the order
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',true);
select public.station_receive((select id from public.orders where code='YB-2050'), 'P-9999')->>'ok' as ok;
select stage, flag from public.orders where code='YB-2050';
-- @right seal at station, wash, assign delivery, pack
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',true);
select public.station_receive((select id from public.orders where code='YB-2050'), 'p-1001')->>'message' as m1;
select public.station_advance((select id from public.orders where code='YB-2050'), 'cleaned')->>'ok' as skip_ok;
select public.station_advance((select id from public.orders where code='YB-2050'), 'cleaning')->>'ok' as c1;
select public.station_advance((select id from public.orders where code='YB-2050'), 'cleaned')->>'ok' as c2;
select public.station_dispatch((select id from public.orders where code='YB-2050'), 'D-2001')->>'message' as no_partner;
select public.assign_partner((select id from public.orders where code='YB-2050'), '00000000-0000-0000-0000-00000000000b', 'delivery')->>'ok' as assigned;
-- @station reuses the pickup seal EXPECT FAIL
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',true);
select public.station_dispatch((select id from public.orders where code='YB-2050'), 'P-1001');
-- @pack with a fresh seal
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',true);
select public.station_dispatch((select id from public.orders where code='YB-2050'), 'YBSEAL:D-2001')->>'message' as msg;
-- @partner delivers with matching seal after photo
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000b',true);
select public.partner_deliver((select id from public.orders where code='YB-2050'), 'D-2001')->>'message' as no_photo;
insert into public.photos (order_id, kind, storage_path) select id, 'delivery', id || '/b.jpg' from public.orders where code='YB-2050';
select public.partner_deliver((select id from public.orders where code='YB-2050'), 'D-2001')->>'message' as msg;
-- @customer sees the full history
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000c',true);
select string_agg(stage::text, ' > ' order by at, id) as history from public.order_events;
select count(*) as photos from public.photos;
-- @customer cannot insert orders directly EXPECT FAIL
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000c',true);
insert into public.orders (station_id, customer_id, service, pickup_date, slot, address) values ('00000000-0000-4000-8000-000000000001','00000000-0000-0000-0000-00000000000c','everyday', current_date + 1, 'morning', 'x');
-- @owner switches a partner off, partner cannot switch the owner off
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',true);
select public.set_member_active('00000000-0000-0000-0000-00000000000b', false)->>'ok' as off;
select active from public.profiles where id = '00000000-0000-0000-0000-00000000000b';
select public.set_member_active('00000000-0000-0000-0000-00000000000b', true)->>'ok' as back_on;
-- @partner switches owner off EXPECT FAIL
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000b',true);
select public.set_member_active('00000000-0000-0000-0000-00000000000a', false);
-- @customer cancels before pickup
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000d',true);
select public.book_order('heavy', public.today_ist(), 'evening', '5 Lake St')->>'ok' as booked;
select public.cancel_order((select id from public.orders where customer_id = auth.uid()))->>'message' as msg;
select stage from public.orders where customer_id = auth.uid();
-- @wrong seal at the door flags the order
reset role;
update public.orders set stage = 'out_for_delivery', delivery_seal = 'D-3001', delivery_partner_id = '00000000-0000-0000-0000-00000000000b' where customer_id = '00000000-0000-0000-0000-00000000000d';
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000b',true);
select public.partner_deliver((select id from public.orders where customer_id = '00000000-0000-0000-0000-00000000000d'), 'D-9999')->>'message' as msg;
select stage, flag from public.orders where customer_id = '00000000-0000-0000-0000-00000000000d';
-- @signed-in person with no profile cannot assign partners EXPECT FAIL
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000ff',true);
select public.assign_partner((select id from public.orders limit 1), '00000000-0000-0000-0000-00000000000b', 'pickup');
-- @customer cannot receive crates EXPECT FAIL
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000c',true);
select public.station_receive((select id from public.orders limit 1), 'X-1234');
-- @counter sale needs staff EXPECT FAIL
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000c',true);
select public.staff_sell_plan('+919800000003', 'solo', 'cash');
-- @owner sells a plan at the counter
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',true);
select public.staff_sell_plan('+919800000003', 'solo', 'cash')->>'ok' as sold;
select public.staff_sell_plan('+919800000099', 'solo', 'cash')->>'ok' as unknown_number;
-- @customer sees their plan and payment
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000c',true);
select plan_code, ends_on - starts_on as days from public.subscriptions;
select amount_inr, method, status from public.payments where plan_code is not null;
-- @second plan starts after the first
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',true);
select public.staff_sell_plan('+919800000003', 'couple', 'upi')->>'ok' as sold;
reset role;
select (select starts_on from public.subscriptions where plan_code = 'couple') = (select ends_on + 1 from public.subscriptions where plan_code = 'solo') as back_to_back;
-- @customer starts an online payment
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000c',true);
select public.start_plan_payment('small')->>'ok' as started;
select status, method from public.payments where plan_code = 'small';
-- @customer confirms own payment EXPECT FAIL
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000c',true);
select public.confirm_plan_payment((select id from public.payments where plan_code = 'small'), 'fake');
-- @webhook confirms the payment once
reset role;
select set_config('test.pay', (select id::text from public.payments where plan_code = 'small'), false) is not null as found;
set role service_role;
select public.confirm_plan_payment(current_setting('test.pay')::uuid, 'plink_1')->>'message' as first;
select public.confirm_plan_payment(current_setting('test.pay')::uuid, 'plink_1')->>'message' as second;
reset role;
select count(*) as plans from public.subscriptions where customer_id = '00000000-0000-0000-0000-00000000000c';
-- @guest cannot start a payment
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000e',true);
select public.start_plan_payment('solo')->>'ok' as started;
-- @partner gets an alert when assigned
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000b',true);
select body from public.notifications order by created_at;
-- @owner reads the report
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',true);
select r->>'orders' as orders, r->>'plans_sold' as plans_sold, r->>'revenue' as revenue from (select public.station_report(public.today_ist() - 30, public.today_ist() + 30) r) x;
-- @partner reads the report EXPECT FAIL
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000b',true);
select public.station_report(public.today_ist() - 30, public.today_ist());
-- @owner edits prices, holidays and service area
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',true);
update public.services set rate_per_kg = 38 where code = 'everyday' returning rate_per_kg;
update public.station_settings set gst_enabled = true returning gst_enabled;
insert into public.service_areas (station_id, name, pincode) values ('00000000-0000-4000-8000-000000000001', 'East Tambaram', '600059') returning name;
insert into public.closures (station_id, day, name) values ('00000000-0000-4000-8000-000000000001', public.today_ist() + 9, 'Test holiday') returning name;
-- @partner edits prices EXPECT FAIL
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000b',true);
insert into public.service_areas (station_id, name) values ('00000000-0000-4000-8000-000000000001', 'Nope');
-- @customer books a time and express
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000d',true);
select public.book_order('everyday', public.today_ist() + 1, 'morning', '5 Lake St', '[]', 1, false, null, null, '16:30', 'express')->>'message' as msg;
select slot, pickup_time, speed, express_fee from public.orders where speed = 'express';
select public.book_order('everyday', public.today_ist() + 1, 'morning', '5 Lake St', '[]', 1, false, null, null, '23:00', 'regular')->>'message' as late;
-- @staff adds a customer, who can later sign in
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',true);
select public.staff_add_customer('+919811111111', 'Lakshmi', '3 Temple St')->>'ok' as added;
select public.staff_add_customer('+919800000002', 'Ravi', null)->>'ok' as team_number;
reset role;
select p.role, p.full_name, p.station_id is not null as has_station, u.phone from public.profiles p join auth.users u on u.id = p.id where p.phone = '+919811111111';
-- @customer adds a customer EXPECT FAIL
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000c',true);
select public.staff_add_customer('+919811111112', 'X', null);
-- @walk-in from check-in to hand back
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',true);
select public.station_walk_in('+919822222222', 'Meena', 'heavy', '[{"name":"Kadai","qty":2}]', 2.4, 1, false, null, 'regular')->>'message' as msg;
reset role;
select set_config('test.walk', (select id::text from public.orders where walk_in), false) is not null as found;
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',true);
select stage, weight_kg, walk_in from public.orders where id = current_setting('test.walk')::uuid;
select public.station_hand_back(current_setting('test.walk')::uuid, 'W-1001')->>'ok' as too_early;
select public.station_advance(current_setting('test.walk')::uuid, 'cleaning')->>'ok' as c1;
select public.station_advance(current_setting('test.walk')::uuid, 'cleaned')->>'ok' as c2;
select public.station_hand_back(current_setting('test.walk')::uuid, 'W-1001')->>'message' as handed;
select stage, delivery_seal from public.orders where id = current_setting('test.walk')::uuid;
-- @owner invites a partner by Gmail, who then signs in with Google
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',true);
insert into public.team_invites (email, role, station_id, full_name) values ('Kumar.Partner@Gmail.com ', 'partner', '00000000-0000-4000-8000-000000000001', 'Kumar') returning email;
reset role;
insert into auth.users (id, email, raw_user_meta_data) values ('00000000-0000-0000-0000-0000000000f1', 'kumar.partner@gmail.com', '{"full_name":"Kumar S"}');
select role, full_name, email, station_id is not null as has_station from public.profiles where id = '00000000-0000-0000-0000-0000000000f1';
select count(*) as invites_left from public.team_invites where email is not null;
-- @customer invites someone EXPECT FAIL
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000d',true);
insert into public.team_invites (email, role, station_id) values ('x@gmail.com', 'partner', '00000000-0000-4000-8000-000000000001');
-- @new Google user becomes a customer with their name
reset role;
insert into auth.users (id, email, raw_user_meta_data) values ('00000000-0000-0000-0000-0000000000f2', 'lakshmi@gmail.com', '{"full_name":"Lakshmi R"}');
select role, full_name, email, phone from public.profiles where id = '00000000-0000-0000-0000-0000000000f2';
-- @Google customer saves a free number, and is told to visit the station for a walk-in number
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000f2',true);
select public.set_my_phone('+919833333333')->>'ok' as free_number;
select public.set_my_phone('+919811111111')->>'ok' as walk_in_number;
select public.set_my_phone('12345')->>'ok' as bad_number;
-- @customer cannot link accounts EXPECT FAIL
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000f2',true);
select public.staff_link_customer('+919811111111', 'lakshmi@gmail.com');
-- @staff links the walk-in record to the Google account
reset role;
insert into public.orders (station_id, customer_id, service, pickup_date, slot, address)
select '00000000-0000-4000-8000-000000000001', id, 'everyday', public.today_ist() + 2, 'morning', 'x' from public.profiles where phone = '+919811111111';
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',true);
select public.staff_link_customer('+919811111111', 'nobody@gmail.com')->>'ok' as unknown;
select public.staff_link_customer('+919811111111', 'kumar.partner@gmail.com')->>'ok' as team_member;
select public.staff_link_customer('+919811111111', 'LAKSHMI@gmail.com')->>'message' as linked;
reset role;
select phone, address, (select count(*) from public.orders where customer_id = p.id) as orders from public.profiles p where id = '00000000-0000-0000-0000-0000000000f2';
select count(*) as old_active from public.profiles where full_name = 'Lakshmi' and active;
-- @station master: the staff member who checks a crate in becomes the customer's contact
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',true);
select public.station_walk_in('+919800000003', null, 'everyday', '[]', 1.5, 1, false, null, 'regular')->>'ok' as checked_in;
reset role;
select set_config('test.sm', (select id::text from public.orders where walk_in and stage = 'at_station' order by created_at desc limit 1), false) is not null as found;
select (select full_name from public.profiles where id = o.station_master_id) as station_master from public.orders o where id = current_setting('test.sm')::uuid;
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000c',true);
select public.order_station_contact(current_setting('test.sm')::uuid) as contact;
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000d',true);
select public.order_station_contact(current_setting('test.sm')::uuid) is null as other_customer_sees_nothing;
-- @station master takes over an order and adds their number
reset role;
insert into auth.users (id, phone) values ('00000000-0000-0000-0000-0000000000f9', '919800000009');
update public.profiles set full_name = 'Selvi' where id = '00000000-0000-0000-0000-0000000000f9';
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000f9',true);
select staff_level from public.profiles where id = auth.uid();
select public.claim_station_master(current_setting('test.sm')::uuid)->>'ok' as claimed;
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000c',true);
select public.order_station_contact(current_setting('test.sm')::uuid)->>'name' as name, public.order_station_contact(current_setting('test.sm')::uuid)->>'phone' as phone;
-- @customer claims station master EXPECT FAIL
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000c',true);
select public.claim_station_master(current_setting('test.sm')::uuid);
-- @customer rates a delivered order; a low rating is a complaint the owner hears about
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000c',true);
select public.give_feedback(current_setting('test.sm')::uuid, 5)->>'ok' as not_delivered_yet;
select public.give_feedback((select id from public.orders where stage = 'delivered' and not walk_in order by created_at limit 1), 2, null)->>'ok' as complaint_needs_words;
select public.give_feedback((select id from public.orders where stage = 'delivered' and not walk_in order by created_at limit 1), 2, 'Two tumblers missing', false, 'delivery')->>'message' as msg;
select rating, complaint, about from public.feedback;
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',true);
select count(*) as owner_alerts from public.notifications where body like 'Complaint on %';
-- @customer writes feedback directly EXPECT FAIL
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000c',true);
insert into public.feedback (order_id, customer_id, station_id, rating) select id, customer_id, station_id, 5 from public.orders where customer_id = auth.uid() and stage = 'delivered' limit 1;
-- @another customer sees no feedback
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000d',true);
select count(*) as visible from public.feedback;
-- @owner reads the partner-wise and customer-wise reports
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',true);
select p->>'name' as partner, p->>'pickups' as pickups, p->>'deliveries' as deliveries, p->>'complaints' as complaints, jsonb_array_length(p->'periods') as days, p->'feedback'->0->>'comment' as comment
  from jsonb_array_elements(public.partner_report(public.today_ist() - 30, public.today_ist())) p where p->>'name' = 'Ravi';
select jsonb_array_length(p->'periods') as months from jsonb_array_elements(public.partner_report(public.today_ist() - 300, public.today_ist(), 'month')) p where p->>'name' = 'Ravi';
select c->>'name' as customer, c->>'plan' as plan, c->>'status' as status, (c->>'pickups')::int >= 1 as has_pickups, c->>'renewed_until' is not null as renewed
  from jsonb_array_elements(public.customer_plan_report()) c;
select public.resolve_feedback((select id from public.feedback limit 1))->>'ok' as resolved;
-- @station master reads the partner report EXPECT FAIL
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000f9',true);
select public.partner_report(public.today_ist() - 30, public.today_ist());
-- @partner reads the customer report EXPECT FAIL
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000b',true);
select public.customer_plan_report();
-- @owner saves a station master's number, a partner cannot
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',true);
select public.set_member_phone('00000000-0000-0000-0000-0000000000f9', '+919800000019')->>'ok' as saved;
select public.set_member_phone('00000000-0000-0000-0000-0000000000f9', '+919800000002')->>'ok' as taken;
select public.set_member_phone('00000000-0000-0000-0000-0000000000f9', '123')->>'ok' as bad;
-- @partner sets the owner's number EXPECT FAIL
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000b',true);
select public.set_member_phone('00000000-0000-0000-0000-00000000000a', '+919800000029');
-- @bills: set up a customer on the Solo plan (2 kg a day) and three pickups tomorrow
reset role;
update public.station_settings set gst_enabled = false, gst_rate = 18, extra_kg_rate = 50, min_kg = 2;
update public.services set rate_per_kg = 35 where code = 'everyday';
insert into auth.users (id, phone) values ('00000000-0000-0000-0000-0000000000b1','919800000031');
insert into public.subscriptions (customer_id, station_id, plan_code, starts_on, ends_on) values ('00000000-0000-0000-0000-0000000000b1','00000000-0000-4000-8000-000000000001','solo', public.today_ist(), public.today_ist() + 29);
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b1',true);
select public.book_order('everyday', public.today_ist() + 1, 'morning', '9 Bill St', '[]', 1, true, 'bill-1', 1.5, '10:00', 'express')->>'ok' as a;
-- @bills: second and third booking, one of them outside the plan
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b1',true);
select public.book_order('everyday', public.today_ist() + 1, 'morning', '9 Bill St', '[]', 1, true, 'bill-2', 1.5)->>'ok' as b;
select public.book_order('silver', public.today_ist() + 1, 'morning', '9 Bill St', '[]', 1, true, 'bill-3', 1.5)->>'ok' as c;
-- @station staff hear about the booking
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',true);
select body from public.notifications where body like 'New Express pickup %9 Bill St';
select public.assign_partner(id, '00000000-0000-0000-0000-00000000000b', 'pickup')->>'ok' as ok from public.orders where fragile_note like 'bill-%';
-- @partner cannot finish a pickup without a weight, or with a silly one
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000b',true);
insert into public.photos (order_id, kind, storage_path) select id, 'pickup', id || '/a.jpg' from public.orders where fragile_note like 'bill-%';
select public.partner_collect((select id from public.orders where fragile_note = 'bill-1'), 'B-1001')->>'message' as none;
select public.partner_collect((select id from public.orders where fragile_note = 'bill-1'), 'B-1001', 250)->>'message' as silly;
select public.partner_collect((select id from public.orders where fragile_note = 'bill-1'), 'B-1001', 3.2)->>'ok' as ok;
select public.partner_collect((select id from public.orders where fragile_note = 'bill-2'), 'B-1002', 3.2)->>'ok' as ok2;
select public.partner_collect((select id from public.orders where fragile_note = 'bill-3'), 'B-1003', 1.5)->>'ok' as ok3;
select count(*) as bills_partner_sees from public.order_bills b join public.orders o on o.id = b.order_id where o.fragile_note like 'bill-%';
-- @bills: plan plus 1.2 kg extra and Express is 80; second pickup is by weight 112; silver minimum 240
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b1',true);
select o.fragile_note, b.total, b.status, b.lines from public.order_bills b join public.orders o on o.id = b.order_id order by 1;
select 1 / (case when (select array_agg(b.total order by o.fragile_note) from public.order_bills b join public.orders o on o.id = b.order_id) = array[80, 112, 240]::numeric[] then 1 else 0 end) as totals_right;
select body from public.notifications where body like 'Your bill%' order by body;
-- @another customer sees no bills
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000d',true);
select count(*) as visible from public.order_bills b join public.orders o on o.id = b.order_id where o.customer_id <> auth.uid();
-- @customer changes a bill EXPECT FAIL
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b1',true);
update public.order_bills set total = 1;
-- @partner records a payment EXPECT FAIL
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000b',true);
select public.staff_take_payment((select id from public.orders where fragile_note = 'bill-2'), 'cash');
-- @station weighs again: back inside the plan limit, only Express is left; GST applies to the rest
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',true);
select public.station_receive((select id from public.orders where fragile_note = 'bill-1'), 'B-1001', 1.9)->>'ok' as ok;
update public.station_settings set gst_enabled = true;
select public.station_set_weight((select id from public.orders where fragile_note = 'bill-2'), 4)->>'message' as msg;
select public.station_set_weight((select id from public.orders where fragile_note = 'bill-2'), 0)->>'message' as zero;
select o.fragile_note, b.kg, b.total, b.gst, b.status from public.order_bills b join public.orders o on o.id = b.order_id where o.fragile_note in ('bill-1', 'bill-2') order by 1;
select 1 / (case when (select array_agg(b.total order by o.fragile_note) from public.order_bills b join public.orders o on o.id = b.order_id where o.fragile_note in ('bill-1', 'bill-2')) = array[20, 165]::numeric[] then 1 else 0 end) as totals_right;
-- @staff take the money once, and the weight is then fixed
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',true);
select public.staff_take_payment((select id from public.orders where fragile_note = 'bill-1'), 'upi')->>'message' as paid;
select public.staff_take_payment((select id from public.orders where fragile_note = 'bill-1'), 'cash')->>'message' as again;
select public.staff_take_payment((select id from public.orders where fragile_note = 'bill-1'), 'gold')->>'message' as bad;
select public.station_set_weight((select id from public.orders where fragile_note = 'bill-1'), 5)->>'message' as locked;
select amount_inr, method, status from public.payments where order_id = (select id from public.orders where fragile_note = 'bill-1');
-- @online payment stays off until the station switches it on
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b1',true);
select public.start_order_payment((select id from public.orders where fragile_note = 'bill-2'))->>'message' as off;
reset role;
update public.station_settings set online_payments = true;
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b1',true);
select public.start_order_payment((select id from public.orders where fragile_note = 'bill-2'))->>'ok' as started, public.start_order_payment((select id from public.orders where fragile_note = 'bill-3'))->>'ok' as started3;
-- @someone else pays for my order EXPECT FAIL
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000d',true);
select public.start_order_payment((select id from public.orders where fragile_note = 'bill-2'));
-- @webhook settles a bill once, and tells the owner when the amount no longer matches
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',true);
select public.staff_take_payment((select id from public.orders where fragile_note = 'bill-3'), 'cash')->>'ok' as cash_first;
reset role;
select public.confirm_plan_payment(p.id, 'pay_2')->>'message' as first, public.confirm_plan_payment(p.id, 'pay_2')->>'message' as second from public.payments p where p.status = 'pending' and p.order_id = (select id from public.orders where fragile_note = 'bill-2');
select public.confirm_plan_payment(p.id, 'pay_3')->>'message' as twice from public.payments p where p.status = 'pending' and p.order_id = (select id from public.orders where fragile_note = 'bill-3');
select status, method from public.order_bills where order_id = (select id from public.orders where fragile_note = 'bill-2');
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',true);
select body from public.notifications where body like '%was paid online%';
-- @walk-in needs a real weight and gets a bill
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',true);
select public.station_walk_in('+919822222233', 'Devi', 'heavy', '[]')->>'message' as none;
select public.station_walk_in('+919822222233', 'Devi', 'heavy', '[]', 3)->>'ok' as ok;
select b.total, b.status from public.order_bills b join public.orders o on o.id = b.order_id where o.walk_in order by b.created_at desc limit 1;
-- @phone tokens move with the person who signs in, and nobody can read them
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b1',true);
select public.save_push_token('token-token-token-token-1', 'android');
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000b',true);
select public.save_push_token('token-token-token-token-1', 'android');
reset role;
select count(*) as phones, max(user_id::text) as owner from public.push_tokens;
-- @a phone alert that can't be sent never blocks an order
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',true);
select public.assign_partner((select id from public.orders where fragile_note = 'bill-1'), '00000000-0000-0000-0000-00000000000b', 'delivery')->>'ok' as ok;
-- @customer reads phone tokens EXPECT FAIL
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b1',true);
select * from public.push_tokens;
-- @customer reads the alert secret EXPECT FAIL
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b1',true);
select * from public.push_config;
-- @customer makes their own bill EXPECT FAIL
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b1',true);
select public.make_bill((select id from public.orders where fragile_note = 'bill-2'));
-- @customer cancels, and the station and partner hear about it
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b1',true);
select public.book_order('everyday', public.today_ist() + 2, 'morning', '9 Bill St', '[]', 1, true, 'bill-4', 1.5)->>'ok' as ok;
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',true);
select public.assign_partner((select id from public.orders where fragile_note = 'bill-4'), '00000000-0000-0000-0000-00000000000b', 'pickup')->>'ok' as ok;
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b1',true);
select public.cancel_order((select id from public.orders where fragile_note = 'bill-4'))->>'ok' as ok;
reset role;
select count(*) as told from public.notifications where body like '%was cancelled%' and user_id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b') and created_at > now() - interval '1 second';
