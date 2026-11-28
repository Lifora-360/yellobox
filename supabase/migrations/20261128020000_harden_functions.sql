-- Tighten function access after Supabase's security checks.

-- Fixed search paths, so a function can't be tricked by objects in another schema.
alter function public.is_staff() set search_path = public;
alter function public.is_manager() set search_path = public;
alter function public.is_owner() set search_path = public;
alter function public.clean_seal(text) set search_path = public;
alter function public.today_ist() set search_path = public;
alter function public.result(boolean, text, public.orders) set search_path = public;

-- Trigger functions run on their own; nobody should call them through the API.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.apply_invite_to_existing() from public, anon, authenticated;
revoke execute on function public.on_order_stage() from public, anon, authenticated;
revoke execute on function public.on_order_created() from public, anon, authenticated;

-- Helpers used by the access rules: signed-in people need them (the rules run as them);
-- people who aren't signed in never do.
revoke execute on function public.my_role() from public, anon;
revoke execute on function public.my_level() from public, anon;
revoke execute on function public.my_station() from public, anon;
revoke execute on function public.can_see_order(uuid) from public, anon;
grant execute on function public.my_role() to authenticated;
grant execute on function public.my_level() to authenticated;
grant execute on function public.my_station() to authenticated;
grant execute on function public.can_see_order(uuid) to authenticated;
