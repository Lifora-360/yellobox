-- Google sign-in for all three apps.
--   * Everyone signs in with Google. The profile keeps the Google email; the mobile number
--     becomes a contact field the customer types in (no SMS code).
--   * Partners and staff are invited by Gmail address. Old phone invites still work.
--   * Customers that staff added by phone (walk-ins, phone orders) stay phone records.
--     When that customer later signs in with Google, the counter links the two in person.

-- ---------------------------------------------------------------- profiles
alter table public.profiles add column if not exists email text;
create unique index if not exists profiles_email_key on public.profiles (lower(email));

-- ---------------------------------------------------------------- invites keyed by email or phone
alter table public.team_invites drop constraint if exists team_invites_pkey;
alter table public.team_invites add column if not exists id uuid not null default gen_random_uuid();
alter table public.team_invites add primary key (id);
alter table public.team_invites alter column phone drop not null;
alter table public.team_invites add column if not exists email text;
alter table public.team_invites add constraint team_invites_phone_key unique (phone);
create unique index if not exists team_invites_email_key on public.team_invites (lower(email));
alter table public.team_invites add constraint invite_has_contact check (email is not null or phone is not null);
alter table public.team_invites add constraint invite_email_shape check (email is null or email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$');

-- A new sign-in takes an invite that matches its email (or phone); anyone else is a customer or guest.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  e164 text := case when new.phone is null or new.phone = '' then null
                    when left(new.phone, 1) = '+' then new.phone else '+' || new.phone end;
  mail text := nullif(lower(trim(coalesce(new.email, ''))), '');
  nm   text := nullif(trim(coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', '')), '');
  inv  team_invites;
begin
  select * into inv from team_invites
   where (mail is not null and lower(email) = mail) or (e164 is not null and phone = e164)
   limit 1;
  if found then
    insert into profiles (id, role, staff_level, station_id, full_name, phone, email)
    values (new.id, inv.role, inv.staff_level, inv.station_id, coalesce(inv.full_name, nm), coalesce(e164, inv.phone), mail);
    delete from team_invites where id = inv.id;
  else
    insert into profiles (id, role, station_id, phone, email, full_name)
    values (new.id,
            (case when coalesce(new.is_anonymous, false) then 'guest' else 'customer' end)::app_role,
            (select id from stations where active order by created_at limit 1),
            e164, mail, nm);
  end if;
  return new;
end $$;

-- A guest who signs in with Google keeps their account: Supabase adds the email to the same user.
create or replace function public.handle_user_email() returns trigger
language plpgsql security definer set search_path = public as $$
declare mail text := nullif(lower(trim(coalesce(new.email, ''))), '');
begin
  if mail is not null and mail is distinct from lower(coalesce(old.email, '')) then
    update profiles set email = mail,
                        role = case when role = 'guest' then 'customer'::app_role else role end,
                        full_name = coalesce(full_name, nullif(trim(coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', '')), ''))
     where id = new.id and email is null
       and not exists (select 1 from profiles o where lower(o.email) = mail and o.id <> new.id);
  end if;
  return new;
end $$;
drop trigger if exists on_auth_user_email on auth.users;
create trigger on_auth_user_email after update of email on auth.users
  for each row execute function public.handle_user_email();

-- An invite for someone who already has an account upgrades them straight away.
create or replace function public.apply_invite_to_existing() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update profiles
     set role = new.role, staff_level = new.staff_level, station_id = new.station_id,
         full_name = coalesce(new.full_name, full_name)
   where (new.email is not null and lower(email) = lower(new.email))
      or (new.phone is not null and phone = new.phone);
  if found then delete from team_invites where id = new.id; return null; end if;
  return new;
end $$;

-- Invites are stored lower-case so matching is simple.
create or replace function public.tidy_invite() returns trigger
language plpgsql as $$
begin
  new.email := nullif(lower(trim(coalesce(new.email, ''))), '');
  return new;
end $$;
drop trigger if exists tidy_invite on public.team_invites;
create trigger tidy_invite before insert on public.team_invites
  for each row execute function public.tidy_invite();

-- ---------------------------------------------------------------- the customer's own mobile number
-- No SMS code: the number is for the partner to call and for the counter to find them.
-- A number already on another account (for example a walk-in record) is linked at the counter.
create or replace function public.set_my_phone(p_phone text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me profiles;
begin
  select * into me from profiles where id = auth.uid();
  if not found then raise exception 'Sign in first.'; end if;
  if p_phone is null or p_phone !~ '^\+91[6-9][0-9]{9}$' then
    return jsonb_build_object('ok', false, 'message', 'Enter a 10-digit Indian mobile number.');
  end if;
  if me.phone = p_phone then return jsonb_build_object('ok', true, 'message', 'Saved'); end if;
  if exists (select 1 from profiles where phone = p_phone and id <> me.id) then
    return jsonb_build_object('ok', false, 'message',
      'This number is already on a YelloBox account, maybe from a station visit. Show this screen at the station and they will link it to you.');
  end if;
  update profiles set phone = p_phone where id = me.id;
  return jsonb_build_object('ok', true, 'message', 'Saved');
end $$;

-- Staff link a customer's earlier phone record (walk-ins, plans sold at the counter) to the
-- Google account they now sign in with. Done in person, with the customer's phone in hand.
create or replace function public.staff_link_customer(p_phone text, p_email text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare old profiles; cur profiles; mail text := lower(trim(coalesce(p_email, '')));
begin
  if not is_staff() then raise exception 'Only station staff can link customers.'; end if;
  select * into cur from profiles where lower(email) = mail;
  if not found then
    return jsonb_build_object('ok', false, 'message', 'No one has signed in with that Google account yet. Ask them to sign in to the YelloBox app first.');
  end if;
  if cur.role not in ('customer', 'guest') then
    return jsonb_build_object('ok', false, 'message', 'That Google account belongs to a YelloBox team member.');
  end if;
  select * into old from profiles where phone = p_phone;
  if not found then
    update profiles set phone = p_phone where id = cur.id;
    return jsonb_build_object('ok', true, 'message', 'Number saved on their account.');
  end if;
  if old.id = cur.id then return jsonb_build_object('ok', true, 'message', 'Already linked.'); end if;
  if old.role not in ('customer', 'guest') or old.email is not null then
    return jsonb_build_object('ok', false, 'message', 'That number is on another Google account. It can’t be moved.');
  end if;

  update orders        set customer_id = cur.id where customer_id = old.id;
  update subscriptions set customer_id = cur.id where customer_id = old.id;
  update payments      set customer_id = cur.id where customer_id = old.id;
  update notifications set user_id     = cur.id where user_id     = old.id;
  update profiles      set referred_by = cur.id where referred_by = old.id;
  update profiles set phone = null, active = false where id = old.id;
  update profiles set phone = p_phone,
                      full_name = coalesce(full_name, old.full_name),
                      address = coalesce(address, old.address),
                      station_id = coalesce(station_id, old.station_id),
                      role = 'customer'
   where id = cur.id;
  return jsonb_build_object('ok', true, 'message', 'Linked. Their earlier orders and plan are now on their Google account.');
end $$;

do $$
declare f text;
begin
  foreach f in array array['set_my_phone(text)', 'staff_link_customer(text, text)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  revoke execute on function public.handle_user_email() from public, anon, authenticated;
  revoke execute on function public.tidy_invite() from public, anon, authenticated;
end $$;

-- ---------------------------------------------------------------- counter plan sales
-- Same as before, with wording for Google sign-in: the customer adds their mobile in the Me tab.
create or replace function public.staff_sell_plan(p_phone text, p_plan text, p_method text default 'cash') returns jsonb
language plpgsql security definer set search_path = public as $$
declare c profiles; pr record; sub subscriptions;
begin
  if not is_staff() then raise exception 'Only station staff can sell plans.'; end if;
  if p_method not in ('cash', 'upi', 'card') then return jsonb_build_object('ok', false, 'message', 'Choose cash, UPI or card.'); end if;
  select * into c from profiles where phone = p_phone and role = 'customer';
  if not found then
    return jsonb_build_object('ok', false, 'message', 'No customer with that number. Ask them to add their mobile number in the Me tab of the app, or add them under Customers.');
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
