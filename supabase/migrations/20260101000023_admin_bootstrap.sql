-- T-026a: first-admin bootstrap, Deputy rule, handing over (OPERATOR-CONSOLE O-01 to O-05).
-- Two adults hold admin seats: 'operator' and 'deputy'. Both have the operator role in profiles, but
-- the seat table says who is really an admin. Seats are created only by the service-role bootstrap
-- tool or by an existing seat holder (with the authenticator app) handing over.

-- Fix: the role helpers returned NULL (not false) for a user who is not active, and
-- "if not NULL" does not raise in plpgsql, so guards such as pending_families, decide_family and
-- issue_invite let pending or suspended accounts through. They now always return true or false.
create or replace function public.is_student() returns boolean
language sql stable security definer set search_path = '' as $$ select coalesce(public.my_role() = 'student', false) $$;
create or replace function public.is_parent() returns boolean
language sql stable security definer set search_path = '' as $$ select coalesce(public.my_role() = 'parent', false) $$;
create or replace function public.is_mentor() returns boolean
language sql stable security definer set search_path = '' as $$ select coalesce(public.my_role() = 'mentor', false) $$;
create or replace function public.is_council() returns boolean
language sql stable security definer set search_path = '' as $$ select coalesce(public.my_role() in ('council', 'operator'), false) $$;
create or replace function public.is_operator() returns boolean
language sql stable security definer set search_path = '' as $$ select coalesce(public.my_role() = 'operator', false) $$;
create or replace function public.is_adult() returns boolean
language sql stable security definer set search_path = '' as $$ select coalesce(public.my_role() in ('parent', 'mentor', 'operator'), false) $$;

create table public.staff_seats (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  seat text not null check (seat in ('operator', 'deputy')),
  added_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.staff_seats enable row level security;
revoke all on public.staff_seats from public, anon, authenticated;

-- Recovery codes: only hashes are stored. Ten per admin, stored once.
create table public.staff_recovery_codes (
  profile_id uuid not null references public.profiles (id) on delete cascade,
  code_hash text not null,
  used_at timestamptz,
  primary key (profile_id, code_hash)
);
alter table public.staff_recovery_codes enable row level security;
revoke all on public.staff_recovery_codes from public, anon, authenticated;

-- True for a seat holder who signed in with the authenticator app.
create function public.is_seat_mfa() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_operator_mfa() and exists (select 1 from public.staff_seats where profile_id = auth.uid())
$$;
revoke all on function public.is_seat_mfa() from public, anon;
grant execute on function public.is_seat_mfa() to authenticated;

create function public.deputy_exists() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.staff_seats s join public.profiles p on p.id = s.profile_id
    where s.seat = 'deputy' and p.status = 'active')
$$;
revoke all on function public.deputy_exists() from public, anon, authenticated;

-- Console banner flag (O-03): true until a Deputy exists.
create function public.admin_needs_deputy() returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_seat_mfa() then
    raise exception 'admin sign-in with the authenticator app is required' using errcode = '42501';
  end if;
  return not public.deputy_exists();
end $$;
revoke all on function public.admin_needs_deputy() from public, anon;
grant execute on function public.admin_needs_deputy() to authenticated;

-- An admin account never carries parent powers (O-02): it cannot be a parent in a family link.
create function public.families_parent_must_be_parent() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.profiles where id = new.parent_id and role = 'parent') then
    raise exception 'only a parent account can be linked as a parent' using errcode = '22023';
  end if;
  return new;
end $$;
revoke all on function public.families_parent_must_be_parent() from public, anon, authenticated;
create trigger families_parent_must_be_parent before insert or update of parent_id on public.families
  for each row execute function public.families_parent_must_be_parent();

-- Service role only. Creates the first seats. Operator first, then Deputy; each only once.
create function public.bootstrap_admin(p_profile uuid, p_seat text) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if p_seat not in ('operator', 'deputy') then
    raise exception 'unknown seat' using errcode = '22023';
  end if;
  if not exists (select 1 from public.profiles where id = p_profile and role = 'operator' and status = 'active')
     or exists (select 1 from public.families where parent_id = p_profile or child_id = p_profile) then
    raise exception 'not an admin-only account' using errcode = '22023';
  end if;
  if exists (select 1 from public.staff_seats where profile_id = p_profile) then
    raise exception 'this account already has a seat' using errcode = '22023';
  end if;
  if exists (select 1 from public.staff_seats where seat = p_seat) then
    raise exception 'the % seat is already filled', p_seat using errcode = '55000';
  end if;
  if p_seat = 'deputy' and not exists (select 1 from public.staff_seats where seat = 'operator') then
    raise exception 'create the operator first' using errcode = '55000';
  end if;
  insert into public.staff_seats (profile_id, seat, added_by) values (p_profile, p_seat, null);
  perform public.audit_parent_action(p_profile, 'admin_bootstrap_' || p_seat, 'profiles:' || p_profile::text);
  return 'ok';
end $$;

create function public.store_recovery_codes(p_profile uuid, p_hashes text[]) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.staff_seats where profile_id = p_profile) then
    raise exception 'no admin seat for this account' using errcode = '22023';
  end if;
  if coalesce(array_length(p_hashes, 1), 0) <> 10 then
    raise exception 'exactly ten recovery codes are needed' using errcode = '22023';
  end if;
  if exists (select 1 from public.staff_recovery_codes where profile_id = p_profile) then
    raise exception 'recovery codes already stored' using errcode = '55000';
  end if;
  insert into public.staff_recovery_codes (profile_id, code_hash) select p_profile, h from unnest(p_hashes) as h;
  return 'ok';
end $$;
revoke all on function public.bootstrap_admin(uuid, text) from public, anon, authenticated;
revoke all on function public.store_recovery_codes(uuid, text[]) from public, anon, authenticated;
grant execute on function public.bootstrap_admin(uuid, text) to service_role;
grant execute on function public.store_recovery_codes(uuid, text[]) to service_role;

-- Handing over (O-05). The remaining adult adds the new one first, then removes the old one.
create function public.add_admin_seat(p_profile uuid, p_seat text) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_seat_mfa() then
    raise exception 'admin sign-in with the authenticator app is required' using errcode = '42501';
  end if;
  if p_seat not in ('operator', 'deputy') then
    raise exception 'unknown seat' using errcode = '22023';
  end if;
  if not exists (select 1 from public.profiles where id = p_profile and role = 'operator' and status = 'active')
     or exists (select 1 from public.families where parent_id = p_profile or child_id = p_profile) then
    raise exception 'not an admin-only account' using errcode = '22023';
  end if;
  if exists (select 1 from public.staff_seats where profile_id = p_profile) then
    raise exception 'this account already has a seat' using errcode = '22023';
  end if;
  insert into public.staff_seats (profile_id, seat, added_by) values (p_profile, p_seat, auth.uid());
  perform public.audit_parent_action(auth.uid(), 'admin_seat_add', 'profiles:' || p_profile::text);
  return 'ok';
end $$;

create function public.remove_admin_seat(p_profile uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  gone public.staff_seats;
begin
  if not public.is_seat_mfa() then
    raise exception 'admin sign-in with the authenticator app is required' using errcode = '42501';
  end if;
  if p_profile = auth.uid() then
    raise exception 'ask the other adult to remove you' using errcode = '22023';
  end if;
  select * into gone from public.staff_seats where profile_id = p_profile;
  if not found then
    raise exception 'no such seat' using errcode = '22023';
  end if;
  -- After removal: at least two adults, and an Operator and a Deputy must both remain.
  if (select count(*) from public.staff_seats where profile_id <> p_profile) < 2
     or not exists (select 1 from public.staff_seats where profile_id <> p_profile and seat = 'operator')
     or not exists (select 1 from public.staff_seats where profile_id <> p_profile and seat = 'deputy') then
    raise exception 'add the new adult first: at least two adults, an Operator and a Deputy, must remain' using errcode = '55000';
  end if;
  delete from public.staff_seats where profile_id = p_profile;
  delete from public.staff_recovery_codes where profile_id = p_profile;
  update public.profiles set role = 'student', status = 'suspended' where id = p_profile;
  perform public.audit_parent_action(auth.uid(), 'admin_seat_remove', 'profiles:' || p_profile::text);
  return 'ok';
end $$;
revoke all on function public.add_admin_seat(uuid, text) from public, anon;
revoke all on function public.remove_admin_seat(uuid) from public, anon;
grant execute on function public.add_admin_seat(uuid, text) to authenticated;
grant execute on function public.remove_admin_seat(uuid) to authenticated;

-- The Deputy rule: no family can be approved while there is no Deputy (O-03).
create or replace function public.decide_family(p_parent uuid, p_decision text, p_note text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  note_clean text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if not public.is_operator_mfa() then
    raise exception 'operator sign-in with the authenticator app is required' using errcode = '42501';
  end if;
  if p_decision not in ('approve', 'ask_more', 'flag', 'decline') then
    raise exception 'unknown decision' using errcode = '22023';
  end if;
  if not exists (select 1 from public.profiles where id = p_parent and role = 'parent' and status = 'pending') then
    raise exception 'not a pending parent' using errcode = '22023';
  end if;
  if p_decision in ('decline', 'ask_more', 'flag') and note_clean is null then
    raise exception 'a note is needed for this decision' using errcode = '22023';
  end if;
  if char_length(coalesce(note_clean, '')) > 500 then
    raise exception 'note too long' using errcode = '22023';
  end if;
  if p_decision = 'approve' and not public.deputy_exists() then
    raise exception 'no family can be approved until a Deputy exists' using errcode = '55000';
  end if;

  insert into public.family_reviews (parent_id, decision, note, decided_by)
    values (p_parent, p_decision, note_clean, me);
  if p_decision = 'approve' then
    update public.profiles set status = 'active' where id = p_parent;
  elsif p_decision = 'decline' then
    update public.profiles set status = 'suspended' where id = p_parent;
  end if;
  perform public.audit_parent_action(me, 'family_' || p_decision, 'profiles:' || p_parent::text);
  return 'ok';
end $$;
