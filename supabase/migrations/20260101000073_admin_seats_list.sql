-- T-144c2c: read the admin seats and the accounts that could take one (O-05 hand-over screen).
-- staff_seats has no client read, so this security-definer function is the only way to see it.
-- Seat holders signed in with the authenticator app only. Returns names, never emails.
create function public.admin_seats_list()
returns table (profile_id uuid, display_name text, seat text, is_me boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_seat_mfa() then
    raise exception 'admin sign-in with the authenticator app is required' using errcode = '42501';
  end if;
  return query
    select s.profile_id, p.display_name, s.seat, s.profile_id = auth.uid()
      from public.staff_seats s join public.profiles p on p.id = s.profile_id
    union all
    select p.id, p.display_name, null::text, false
      from public.profiles p
     where p.role = 'operator' and p.status = 'active'
       and not exists (select 1 from public.staff_seats s where s.profile_id = p.id)
       and not exists (select 1 from public.families f where f.parent_id = p.id or f.child_id = p.id);
end $$;
revoke all on function public.admin_seats_list() from public, anon;
grant execute on function public.admin_seats_list() to authenticated;
