-- YelloBox starting data: the Tambaram station, its prices and plans.
-- Prices are the working figures from the requirements doc and can be changed in the station app.

insert into public.stations (id, name, address, phone)
values ('00000000-0000-4000-8000-000000000001', 'YelloBox Hygiene Station, Tambaram', 'Tambaram, Chennai', null)
on conflict (id) do nothing;

insert into public.station_settings (station_id)
values ('00000000-0000-4000-8000-000000000001')
on conflict (station_id) do nothing;

insert into public.services (station_id, code, name, rate_per_kg, in_plan) values
  ('00000000-0000-4000-8000-000000000001', 'everyday', 'Everyday wash',     35, true),
  ('00000000-0000-4000-8000-000000000001', 'heavy',    'Heavy cookware',    40, true),
  ('00000000-0000-4000-8000-000000000001', 'pooja',    'Pooja brass care',  80, false),
  ('00000000-0000-4000-8000-000000000001', 'silver',   'Silver polish',    120, false)
on conflict (station_id, code) do nothing;

insert into public.plans (code, name, price_inr, kg_per_day, pickups_per_day, people, perk) values
  ('solo',     'Solo',            2499,  2,   1, '1 person',    'Daily pickup, one slot'),
  ('couple',   'Couple',          3499,  3.5, 1, '2 people',    'Daily pickup, choose your slot'),
  ('small',    'Small Family',    4499,  5,   1, '3 to 4 people','Heavy cookware included'),
  ('standard', 'Standard Family', 5699,  6.5, 1, '4 to 5 people','Heavy cookware included'),
  ('joint',    'Joint Family',    8999, 10,   2, '6 or more',   'Morning and evening pickups')
on conflict (code) do nothing;

insert into public.closures (station_id, day, name) values
  ('00000000-0000-4000-8000-000000000001', '2027-01-15', 'Pongal'),
  ('00000000-0000-4000-8000-000000000001', '2027-01-16', 'Mattu Pongal')
on conflict (station_id, day) do nothing;

-- First owner: replace the number with the owner's mobile, then run this once.
-- When that number signs in to the station app it becomes the owner.
-- insert into public.team_invites (phone, role, staff_level, station_id, full_name)
-- values ('+919800000000', 'staff', 'owner', '00000000-0000-4000-8000-000000000001', 'Owner');
