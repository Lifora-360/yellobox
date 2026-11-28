-- YelloBox: initial schema.
-- One database for the customer, partner and station apps. Row-level security decides
-- what each signed-in person can read or change; the apps only choose which menu to show.


-- ---------------------------------------------------------------- types
create type public.app_role     as enum ('customer', 'guest', 'partner', 'staff');
create type public.staff_level  as enum ('owner', 'manager', 'counter');
create type public.service_code as enum ('everyday', 'heavy', 'pooja', 'silver');
create type public.pickup_slot  as enum ('morning', 'evening');
create type public.order_stage  as enum ('requested', 'pickup_assigned', 'collected', 'at_station',
                                         'cleaning', 'cleaned', 'out_for_delivery', 'delivered', 'cancelled');
create type public.photo_kind   as enum ('pickup', 'damage', 'arrival', 'cleaned', 'packed', 'delivery', 'walk_in');
create type public.seal_status  as enum ('issued', 'fixed', 'verified', 'broken', 'void');

-- ---------------------------------------------------------------- stations and settings
create table public.stations (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  address    text,
  phone      text,
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.station_settings (
  station_id           uuid primary key references public.stations on delete cascade,
  gst_enabled          boolean not null default false,
  gst_rate             numeric(5,2) not null default 18,
  gstin                text,
  require_scan         boolean not null default true,     -- seals must be scanned, not typed
  turnaround_min_hours int not null default 3,
  turnaround_max_hours int not null default 5,
  extra_kg_rate        numeric(8,2) not null default 50,  -- over a plan's daily kg
  min_kg               numeric(6,2) not null default 2,
  morning_slot         text not null default 'Morning',   -- exact hours to be confirmed
  evening_slot         text not null default 'Evening'
);

create table public.service_areas (
  id         uuid primary key default gen_random_uuid(),
  station_id uuid not null references public.stations on delete cascade,
  name       text not null,
  pincode    text,
  unique (station_id, name)
);

create table public.services (
  station_id  uuid not null references public.stations on delete cascade,
  code        public.service_code not null,
  name        text not null,
  rate_per_kg numeric(8,2) not null,
  in_plan     boolean not null,
  primary key (station_id, code)
);

create table public.plans (
  code            text primary key,
  name            text not null,
  price_inr       int not null check (price_inr >= 0),
  kg_per_day      numeric(5,2) not null,
  pickups_per_day int not null default 1,
  people          text not null,
  perk            text not null,
  active          boolean not null default true
);

create table public.closures (
  id         uuid primary key default gen_random_uuid(),
  station_id uuid not null references public.stations on delete cascade,
  day        date not null,
  name       text not null,
  unique (station_id, day)
);

-- ---------------------------------------------------------------- people
create table public.profiles (
  id            uuid primary key references auth.users on delete cascade,
  role          public.app_role not null default 'customer',
  staff_level   public.staff_level,
  station_id    uuid references public.stations,
  full_name     text,
  phone         text unique,
  address       text,
  area          text,
  pincode       text,
  referral_code text unique default upper(substr(md5(gen_random_uuid()::text), 1, 8)),
  referred_by   uuid references public.profiles,
  active        boolean not null default true,
  created_at    timestamptz not null default now(),
  constraint staff_has_level check ((role = 'staff') = (staff_level is not null))
);

-- Partners and staff are invited by phone. When that phone signs in for the first time,
-- the new profile takes the invited role; everyone else becomes a customer (or a guest).
create table public.team_invites (
  phone       text primary key,
  role        public.app_role not null check (role in ('partner', 'staff')),
  staff_level public.staff_level,
  station_id  uuid not null references public.stations,
  full_name   text,
  invited_by  uuid references public.profiles,
  created_at  timestamptz not null default now(),
  constraint invite_level check ((role = 'staff') = (staff_level is not null))
);

-- ---------------------------------------------------------------- helpers (used by policies)
create or replace function public.my_role() returns public.app_role
language sql stable security definer set search_path = public as
$$ select role from profiles where id = auth.uid() and active $$;

create or replace function public.my_level() returns public.staff_level
language sql stable security definer set search_path = public as
$$ select staff_level from profiles where id = auth.uid() and active and role = 'staff' $$;

create or replace function public.my_station() returns uuid
language sql stable security definer set search_path = public as
$$ select station_id from profiles where id = auth.uid() and active $$;

create or replace function public.is_staff() returns boolean
language sql stable as $$ select public.my_role() = 'staff' $$;

create or replace function public.is_manager() returns boolean
language sql stable as $$ select public.my_level() in ('owner', 'manager') $$;

create or replace function public.is_owner() returns boolean
language sql stable as $$ select public.my_level() = 'owner' $$;

-- ---------------------------------------------------------------- plans and money
create table public.subscriptions (
  id          uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.profiles on delete cascade,
  station_id  uuid not null references public.stations,
  plan_code   text not null references public.plans,
  starts_on   date not null,
  ends_on     date not null,
  status      text not null default 'active' check (status in ('active', 'paused', 'expired', 'cancelled')),
  paused_days int not null default 0 check (paused_days between 0 and 7),
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------- orders
create sequence public.order_code_seq start 2050;

create table public.orders (
  id                  uuid primary key default gen_random_uuid(),
  code                text not null unique default ('YB-' || nextval('public.order_code_seq')),
  station_id          uuid not null references public.stations,
  customer_id         uuid not null references public.profiles,
  service             public.service_code not null,
  stage               public.order_stage not null default 'requested',
  pickup_date         date not null,
  slot                public.pickup_slot not null,
  crates              int not null default 1 check (crates between 1 and 4),
  fragile             boolean not null default false,
  fragile_note        text,
  address             text not null,
  est_kg              numeric(6,2),
  weight_kg           numeric(6,2),
  pickup_partner_id   uuid references public.profiles,
  delivery_partner_id uuid references public.profiles,
  pickup_seal         text,
  delivery_seal       text,
  walk_in             boolean not null default false,
  flag                text,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index orders_customer_idx on public.orders (customer_id, created_at desc);
create index orders_station_stage_idx on public.orders (station_id, stage);
create index orders_pickup_partner_idx on public.orders (pickup_partner_id) where stage = 'pickup_assigned';
create index orders_delivery_partner_idx on public.orders (delivery_partner_id) where stage = 'out_for_delivery';

create table public.order_items (
  id       uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders on delete cascade,
  name     text not null,
  qty      int not null check (qty > 0)
);

create table public.order_events (
  id       bigint generated always as identity primary key,
  order_id uuid not null references public.orders on delete cascade,
  stage    public.order_stage not null,
  actor_id uuid references public.profiles,
  note     text,
  at       timestamptz not null default now()
);

create table public.seals (
  code       text primary key,
  station_id uuid not null references public.stations,
  status     public.seal_status not null default 'issued',
  order_id   uuid references public.orders,
  issued_at  timestamptz not null default now()
);

create table public.photos (
  id           uuid primary key default gen_random_uuid(),
  order_id     uuid not null references public.orders on delete cascade,
  kind         public.photo_kind not null,
  storage_path text not null,          -- object in the private "evidence" bucket
  seal_code    text,
  note         text,
  taken_by     uuid references public.profiles default auth.uid(),
  taken_at     timestamptz not null default now()
);

create table public.damage_reports (
  id                   uuid primary key default gen_random_uuid(),
  order_id             uuid not null references public.orders on delete cascade,
  item                 text not null,
  note                 text,
  photo_id             uuid references public.photos,
  customer_approved_at timestamptz,
  created_at           timestamptz not null default now()
);

create table public.payments (
  id              uuid primary key default gen_random_uuid(),
  customer_id     uuid not null references public.profiles,
  order_id        uuid references public.orders,
  subscription_id uuid references public.subscriptions,
  amount_inr      numeric(10,2) not null,
  gst_inr         numeric(10,2) not null default 0,
  method          text not null check (method in ('upi', 'card', 'netbanking', 'cash', 'plan', 'credit')),
  provider_ref    text,
  status          text not null default 'pending' check (status in ('pending', 'paid', 'failed', 'refunded')),
  created_at      timestamptz not null default now()
);

create table public.partner_locations (
  partner_id uuid primary key references public.profiles on delete cascade,
  order_id   uuid references public.orders,
  lat        double precision not null,
  lng        double precision not null,
  heading    real,
  updated_at timestamptz not null default now()
);

create table public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles on delete cascade,
  order_id   uuid references public.orders on delete cascade,
  body       text not null,
  channels   text[] not null default '{in_app,sms,whatsapp}',
  read_at    timestamptz,
  created_at timestamptz not null default now()
);

-- Who may see an order. Security definer so policies on other tables can reuse it without recursion.
create or replace function public.can_see_order(o uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from orders x
    where x.id = o
      and (   x.customer_id = auth.uid()
           or x.pickup_partner_id = auth.uid()
           or x.delivery_partner_id = auth.uid()
           or (public.is_staff() and x.station_id = public.my_station()))
  )
$$;

-- ---------------------------------------------------------------- triggers
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  e164 text := case when new.phone is null or new.phone = '' then null
                    when left(new.phone, 1) = '+' then new.phone else '+' || new.phone end;
  inv  team_invites;
begin
  select * into inv from team_invites where phone = e164;
  if found then
    insert into profiles (id, role, staff_level, station_id, full_name, phone)
    values (new.id, inv.role, inv.staff_level, inv.station_id, inv.full_name, e164);
    delete from team_invites where phone = e164;
  else
    insert into profiles (id, role, station_id, phone)
    values (new.id,
            (case when coalesce(new.is_anonymous, false) then 'guest' else 'customer' end)::app_role,
            (select id from stations where active order by created_at limit 1),
            e164);
  end if;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- An invite for someone who is already a customer upgrades them straight away.
create or replace function public.apply_invite_to_existing() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update profiles
     set role = new.role, staff_level = new.staff_level, station_id = new.station_id,
         full_name = coalesce(new.full_name, full_name)
   where phone = new.phone;
  if found then delete from team_invites where phone = new.phone; return null; end if;
  return new;
end $$;

create trigger on_team_invite after insert on public.team_invites
  for each row execute function public.apply_invite_to_existing();

-- Record every stage change and tell the customer.
create or replace function public.on_order_stage() returns trigger
language plpgsql security definer set search_path = public as $$
declare msg text;
begin
  new.updated_at := now();
  if tg_op = 'INSERT' or new.stage is distinct from old.stage then
    insert into order_events (order_id, stage, actor_id) values (new.id, new.stage, auth.uid());
    msg := case new.stage
      when 'requested'        then 'We have your pickup request ' || new.code || '.'
      when 'pickup_assigned'  then 'A partner will collect ' || new.code || ' on your chosen slot.'
      when 'collected'        then new.code || ' is collected and sealed.'
      when 'at_station'       then new.code || ' reached the station. Seal checked.'
      when 'cleaning'         then new.code || ' is being washed and sanitised.'
      when 'cleaned'          then new.code || ' is clean. Packing it now.'
      when 'out_for_delivery' then new.code || ' is on its way back. Check the seal at your door.'
      when 'delivered'        then new.code || ' delivered. Thank you!'
      when 'cancelled'        then new.code || ' was cancelled.'
    end;
    insert into notifications (user_id, order_id, body) values (new.customer_id, new.id, msg);
  end if;
  return new;
end $$;

-- BEFORE so updated_at is set; the events and notifications reference new.id, which exists by then
-- only for updates, so inserts are handled AFTER.
create trigger order_stage_update before update on public.orders
  for each row execute function public.on_order_stage();

create or replace function public.on_order_created() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into order_events (order_id, stage, actor_id) values (new.id, new.stage, auth.uid());
  insert into notifications (user_id, order_id, body) values (new.customer_id, new.id, 'We have your pickup request ' || new.code || '.');
  return null;
end $$;

create trigger order_created after insert on public.orders
  for each row execute function public.on_order_created();

-- ---------------------------------------------------------------- row-level security
alter table public.stations          enable row level security;
alter table public.station_settings  enable row level security;
alter table public.service_areas     enable row level security;
alter table public.services          enable row level security;
alter table public.plans             enable row level security;
alter table public.closures          enable row level security;
alter table public.profiles          enable row level security;
alter table public.team_invites      enable row level security;
alter table public.subscriptions     enable row level security;
alter table public.orders            enable row level security;
alter table public.order_items       enable row level security;
alter table public.order_events      enable row level security;
alter table public.seals             enable row level security;
alter table public.photos            enable row level security;
alter table public.damage_reports    enable row level security;
alter table public.payments          enable row level security;
alter table public.partner_locations enable row level security;
alter table public.notifications     enable row level security;

-- Reference data: everyone signed in can read; only the owner changes it (managers handle closures).
create policy read_stations  on public.stations         for select to authenticated using (true);
create policy read_settings  on public.station_settings for select to authenticated using (true);
create policy read_areas     on public.service_areas    for select to authenticated using (true);
create policy read_services  on public.services         for select to authenticated using (true);
create policy read_plans     on public.plans            for select to authenticated using (true);
create policy read_closures  on public.closures         for select to authenticated using (true);
create policy owner_stations on public.stations         for all to authenticated using (public.is_owner()) with check (public.is_owner());
create policy owner_settings on public.station_settings for all to authenticated using (public.is_owner() and station_id = public.my_station()) with check (public.is_owner() and station_id = public.my_station());
create policy owner_areas    on public.service_areas    for all to authenticated using (public.is_owner() and station_id = public.my_station()) with check (public.is_owner() and station_id = public.my_station());
create policy owner_services on public.services         for all to authenticated using (public.is_owner() and station_id = public.my_station()) with check (public.is_owner() and station_id = public.my_station());
create policy owner_plans    on public.plans            for all to authenticated using (public.is_owner()) with check (public.is_owner());
create policy mgr_closures   on public.closures         for all to authenticated using (public.is_manager() and station_id = public.my_station()) with check (public.is_manager() and station_id = public.my_station());

-- Profiles: you see yourself; station staff see the people they serve and work with.
create policy self_read   on public.profiles for select to authenticated using (id = auth.uid());
create policy staff_read  on public.profiles for select to authenticated
  using (public.is_staff() and (station_id = public.my_station() or role in ('customer', 'guest')));
create policy partner_reads_customers on public.profiles for select to authenticated
  using (public.my_role() = 'partner' and exists (
    select 1 from public.orders o where o.customer_id = profiles.id
      and (o.pickup_partner_id = auth.uid() or o.delivery_partner_id = auth.uid())
      and o.stage in ('pickup_assigned', 'out_for_delivery')));
create policy self_update on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy owner_update_team on public.profiles for update to authenticated
  using (public.is_owner() and station_id = public.my_station()) with check (public.is_owner() and station_id = public.my_station());
-- People may only edit their own contact details; role, level, station and active are locked
-- to everyone except through the owner's policy above.
revoke update on public.profiles from authenticated;
grant update (full_name, address, area, pincode) on public.profiles to authenticated;

-- Invites: the owner invites anyone; managers invite partners and counter staff.
create policy invites_read on public.team_invites for select to authenticated using (public.is_manager() and station_id = public.my_station());
create policy invites_owner on public.team_invites for insert to authenticated
  with check (station_id = public.my_station() and (public.is_owner()
    or (public.is_manager() and (role = 'partner' or staff_level = 'counter'))));
create policy invites_delete on public.team_invites for delete to authenticated using (public.is_manager() and station_id = public.my_station());

-- Subscriptions and payments: customers see their own; managers and the owner see the station's.
create policy subs_own   on public.subscriptions for select to authenticated using (customer_id = auth.uid());
create policy subs_staff on public.subscriptions for all to authenticated using (public.is_manager() and station_id = public.my_station()) with check (public.is_manager() and station_id = public.my_station());
create policy pay_own    on public.payments for select to authenticated using (customer_id = auth.uid());
create policy pay_mgr    on public.payments for select to authenticated using (public.is_manager() and public.can_see_order(order_id));
create policy pay_staff_insert on public.payments for insert to authenticated with check (public.is_staff());

-- Orders.
create policy orders_read on public.orders for select to authenticated using (public.can_see_order(id));
create policy orders_customer_insert on public.orders for insert to authenticated
  with check (customer_id = auth.uid() and stage = 'requested' and not walk_in
              and public.my_role() in ('customer', 'guest'));
create policy orders_staff_insert on public.orders for insert to authenticated
  with check (public.is_staff() and station_id = public.my_station());
create policy orders_staff_update on public.orders for update to authenticated
  using (public.is_staff() and station_id = public.my_station())
  with check (public.is_staff() and station_id = public.my_station());
-- Partners and customers change orders only through checked functions (phase 2), never directly.

create policy items_read on public.order_items for select to authenticated using (public.can_see_order(order_id));
create policy items_customer_insert on public.order_items for insert to authenticated
  with check (exists (select 1 from public.orders o where o.id = order_id and o.customer_id = auth.uid() and o.stage = 'requested'));
create policy items_staff on public.order_items for all to authenticated
  using (public.is_staff() and public.can_see_order(order_id)) with check (public.is_staff() and public.can_see_order(order_id));

create policy events_read on public.order_events for select to authenticated using (public.can_see_order(order_id));

create policy seals_staff on public.seals for all to authenticated
  using (public.is_staff() and station_id = public.my_station()) with check (public.is_staff() and station_id = public.my_station());
create policy seals_partner on public.seals for select to authenticated using (order_id is not null and public.can_see_order(order_id));

create policy photos_read on public.photos for select to authenticated using (public.can_see_order(order_id));
create policy photos_team_insert on public.photos for insert to authenticated
  with check (public.my_role() in ('partner', 'staff') and public.can_see_order(order_id));
create policy damage_read on public.damage_reports for select to authenticated using (public.can_see_order(order_id));
create policy damage_team_insert on public.damage_reports for insert to authenticated
  with check (public.my_role() in ('partner', 'staff') and public.can_see_order(order_id));

-- Live location: a partner writes their own row; staff see all; a customer sees the partner on their active order.
create policy loc_partner on public.partner_locations for all to authenticated
  using (partner_id = auth.uid()) with check (partner_id = auth.uid() and public.my_role() = 'partner');
create policy loc_staff on public.partner_locations for select to authenticated using (public.is_staff());
create policy loc_customer on public.partner_locations for select to authenticated
  using (order_id is not null and exists (select 1 from public.orders o where o.id = order_id and o.customer_id = auth.uid()
         and o.stage in ('pickup_assigned', 'out_for_delivery')));

create policy notes_own on public.notifications for select to authenticated using (user_id = auth.uid());
create policy notes_mark_read on public.notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------------------------------------------------------------- realtime and storage (Supabase only)
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.orders, public.partner_locations, public.notifications;
  end if;
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'buckets') then
    insert into storage.buckets (id, name, public) values ('evidence', 'evidence', false) on conflict (id) do nothing;
  end if;
end $$;
