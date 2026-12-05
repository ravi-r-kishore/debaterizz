-- UX review: the parent page shows whether the weekly invite is on, with one action, instead of both
-- "Stop" and "Start again" at once. A parent can read only their own state. Returns null for anyone else.
create function public.weekly_invite_on() returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.is_parent() then
    return null;
  end if;
  return not exists (select 1 from public.email_unsubscribes where parent_id = auth.uid());
end $$;

revoke all on function public.weekly_invite_on() from public, anon;
grant execute on function public.weekly_invite_on() to authenticated;
