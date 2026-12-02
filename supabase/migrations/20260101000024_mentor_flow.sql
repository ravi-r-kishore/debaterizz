-- T-027: Adult Mentor flow (PRD 4.4). A signed-in adult with a verified institutional email applies;
-- council recommends; the Operator (a seat holder with the authenticator app) approves.
-- A mentor sees only the debates they are rostered on and has no message feature (none exists).
-- Google sign-in for mentors is a Phase 2 option, so only email accounts are expected here.

create table public.mentor_applications (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  institution text not null check (char_length(institution) between 1 and 80),
  email_domain text not null,
  conduct_version text not null check (char_length(conduct_version) between 1 and 40),
  applied_at timestamptz not null default now(),
  recommended_by uuid references public.profiles (id) on delete set null,
  recommended_at timestamptz,
  recommend_note text check (char_length(recommend_note) <= 500),
  decision text check (decision in ('approve', 'decline')),
  decided_by uuid references public.profiles (id) on delete set null,
  decided_at timestamptz,
  decision_note text check (char_length(decision_note) <= 500)
);
alter table public.mentor_applications enable row level security;
revoke all on public.mentor_applications from public, anon, authenticated;

-- Returns 'ok', 'email_not_verified', 'institutional_email_required', 'conduct_required',
-- 'name_required', 'institution_required' or 'already_applied'. Existing non-mentor accounts raise 42501.
create function public.apply_mentor(p_display_name text, p_institution text, p_conduct_version text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  existing public.user_role;
  mail text;
  verified timestamptz;
  domain text;
  name_clean text := btrim(coalesce(p_display_name, ''));
  inst_clean text := btrim(coalesce(p_institution, ''));
begin
  if me is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  select role into existing from public.profiles where id = me;
  if found and existing <> 'mentor' then
    raise exception 'only a new account can apply as a mentor' using errcode = '42501';
  end if;
  if exists (select 1 from public.mentor_applications where profile_id = me) then
    return 'already_applied';
  end if;
  select lower(email), email_confirmed_at into mail, verified from auth.users where id = me;
  if mail is null or verified is null then
    return 'email_not_verified';
  end if;
  domain := split_part(mail, '@', 2);
  -- Personal mail providers are not institutional. The list is a safety net; the council also checks.
  if position('.' in domain) = 0 or domain in (
      'gmail.com', 'googlemail.com', 'yahoo.com', 'yahoo.in', 'yahoo.co.in', 'ymail.com', 'outlook.com',
      'hotmail.com', 'live.com', 'msn.com', 'icloud.com', 'me.com', 'aol.com', 'proton.me',
      'protonmail.com', 'rediffmail.com', 'mail.com', 'gmx.com', 'zoho.com') then
    return 'institutional_email_required';
  end if;
  if char_length(btrim(coalesce(p_conduct_version, ''))) = 0 then
    return 'conduct_required';
  end if;
  if char_length(name_clean) not between 1 and 40 then
    return 'name_required';
  end if;
  if char_length(inst_clean) not between 1 and 80 then
    return 'institution_required';
  end if;
  insert into public.profiles (id, role, status, display_name)
    values (me, 'mentor', 'pending', name_clean)
    on conflict (id) do nothing;
  insert into public.mentor_applications (profile_id, institution, email_domain, conduct_version)
    values (me, inst_clean, domain, btrim(p_conduct_version));
  return 'ok';
end $$;

-- The queue. Shows the email domain only, never the full address.
create function public.pending_mentors() returns table (
  profile_id uuid, display_name text, institution text, email_domain text,
  applied_at timestamptz, recommended boolean, recommend_note text
) language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin_mfa() then
    raise exception 'admin sign-in with the authenticator app is required' using errcode = '42501';
  end if;
  return query
    select a.profile_id, p.display_name, a.institution, a.email_domain, a.applied_at,
      a.recommended_at is not null, a.recommend_note
    from public.mentor_applications a
    join public.profiles p on p.id = a.profile_id and p.role = 'mentor' and p.status = 'pending'
    where a.decision is null
    order by a.applied_at asc;
end $$;

create function public.recommend_mentor(p_profile uuid, p_note text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  note_clean text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if not public.is_admin_mfa() then
    raise exception 'admin sign-in with the authenticator app is required' using errcode = '42501';
  end if;
  if char_length(coalesce(note_clean, '')) > 500 then
    raise exception 'note too long' using errcode = '22023';
  end if;
  update public.mentor_applications a
    set recommended_by = me, recommended_at = now(), recommend_note = note_clean
    where a.profile_id = p_profile and a.decision is null
      and exists (select 1 from public.profiles p where p.id = p_profile and p.role = 'mentor' and p.status = 'pending');
  if not found then
    raise exception 'not a pending mentor application' using errcode = '22023';
  end if;
  perform public.audit_parent_action(me, 'mentor_recommend', 'profiles:' || p_profile::text);
  return 'ok';
end $$;

create function public.decide_mentor(p_profile uuid, p_decision text, p_note text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  note_clean text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if not public.is_seat_mfa() then
    raise exception 'operator sign-in with the authenticator app is required' using errcode = '42501';
  end if;
  if p_decision not in ('approve', 'decline') then
    raise exception 'unknown decision' using errcode = '22023';
  end if;
  if p_decision = 'decline' and note_clean is null then
    raise exception 'a note is needed to decline' using errcode = '22023';
  end if;
  if char_length(coalesce(note_clean, '')) > 500 then
    raise exception 'note too long' using errcode = '22023';
  end if;
  if not exists (
      select 1 from public.mentor_applications a
      join public.profiles p on p.id = a.profile_id and p.role = 'mentor' and p.status = 'pending'
      where a.profile_id = p_profile and a.decision is null
        and (p_decision = 'decline' or a.recommended_at is not null)) then
    raise exception 'no such application, or the council has not recommended it yet' using errcode = '22023';
  end if;
  update public.mentor_applications
    set decision = p_decision, decided_by = me, decided_at = now(), decision_note = note_clean
    where profile_id = p_profile;
  update public.profiles set status = case p_decision when 'approve' then 'active'::public.profile_status
    else 'suspended'::public.profile_status end where id = p_profile;
  perform public.audit_parent_action(me, 'mentor_' || p_decision, 'profiles:' || p_profile::text);
  return 'ok';
end $$;

revoke all on function public.apply_mentor(text, text, text) from public, anon;
revoke all on function public.pending_mentors() from public, anon;
revoke all on function public.recommend_mentor(uuid, text) from public, anon;
revoke all on function public.decide_mentor(uuid, text, text) from public, anon;
grant execute on function public.apply_mentor(text, text, text) to authenticated;
grant execute on function public.pending_mentors() to authenticated;
grant execute on function public.recommend_mentor(uuid, text) to authenticated;
grant execute on function public.decide_mentor(uuid, text, text) to authenticated;

-- A mentor sees only the debates they are rostered on (everyone else active still sees all).
drop policy debates_read on public.debates;
create policy debates_read on public.debates for select to authenticated
  using (public.me_active() and (not public.is_mentor() or public.is_rostered(id)));
drop policy debate_roles_read on public.debate_roles;
create policy debate_roles_read on public.debate_roles for select to authenticated
  using (public.me_active() and (not public.is_mentor() or public.is_rostered(debate_id)));
drop policy results_read on public.results;
create policy results_read on public.results for select to authenticated
  using ((published_at <= now() and public.me_active() and (not public.is_mentor() or public.is_rostered(debate_id)))
    or public.is_council());
