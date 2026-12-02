-- T-046a: council access, consent and onboarding (COUNCIL-CONSOLE C-01 to C-07, C-102).
--   * The "council" flag (profiles.role = 'council') is set only by the Operator, with the
--     authenticator app, and for a child only when the parent has agreed to the "council" purpose.
--     The purpose is an optional sixth key in the consent scope, off unless the parent turns it on.
--   * Taking the consent back (or revoking all consent) drops the flag at once.
--   * council_can_view: council or operator with the authenticator app (aal2) and an active account.
--     council_can_act: the same, and the four first-login steps are done (the Operator is exempt).
--     Until then the area is read-only.
--   * The practice queue is a separate table of made-up items. It never touches review_items.

-- 1. Consent scope: the five old keys, plus an optional boolean "council".
create or replace function public.consent_scope_ok(p_scope jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select p_scope is not null
    and jsonb_typeof(p_scope) = 'object'
    and (select count(*) from jsonb_object_keys(p_scope)) = 5 + (case when p_scope ? 'council' then 1 else 0 end)
    and jsonb_typeof(p_scope -> 'account') = 'boolean'
    and jsonb_typeof(p_scope -> 'chat') = 'boolean'
    and jsonb_typeof(p_scope -> 'leaderboard') = 'boolean'
    and jsonb_typeof(p_scope -> 'photo') = 'boolean'
    and jsonb_typeof(p_scope -> 'email_reminders') = 'boolean'
    and (not (p_scope ? 'council') or jsonb_typeof(p_scope -> 'council') = 'boolean')
$$;

-- save_consent and revoke_consent as in T-025, plus: no council consent means no council flag.
create or replace function public.save_consent(p_child uuid, p_version text, p_scope jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  version_clean text := btrim(coalesce(p_version, ''));
begin
  if me is null or not public.parent_owns_child(me, p_child) then
    raise exception 'only the parent of this child can save consent' using errcode = '42501';
  end if;
  if char_length(version_clean) not between 1 and 40 or not public.consent_scope_ok(p_scope) then
    return 'invalid_scope';
  end if;
  if not (p_scope ->> 'account')::boolean then
    return 'account_required';
  end if;

  update public.consents set revoked_at = now() where child_id = p_child and revoked_at is null;
  insert into public.consents (parent_id, child_id, version, scope)
    values (me, p_child, version_clean, p_scope);
  update public.families
    set consent_version = version_clean,
        consent_scope = p_scope - 'account',
        consented_at = now(),
        revoked_at = null
    where parent_id = me and child_id = p_child;
  update public.profiles set status = 'active' where id = p_child and role = 'student' and status = 'pending';
  if coalesce((p_scope ->> 'council')::boolean, false) = false then
    update public.profiles set role = 'student' where id = p_child and role = 'council';
  end if;
  perform public.audit_parent_action(me, 'save_consent', 'profiles:' || p_child::text);
  return 'ok';
end $$;

create or replace function public.revoke_consent(p_child uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null or not public.parent_owns_child(me, p_child) then
    raise exception 'only the parent of this child can revoke consent' using errcode = '42501';
  end if;
  update public.consents set revoked_at = now() where child_id = p_child and revoked_at is null;
  update public.families set revoked_at = now() where parent_id = me and child_id = p_child;
  update public.profiles set role = 'student' where id = p_child and role = 'council';
  update public.profiles set status = 'pending' where id = p_child and role = 'student' and status = 'active';
  delete from auth.sessions where user_id = p_child;
  perform public.audit_parent_action(me, 'revoke_consent', 'profiles:' || p_child::text);
  return 'ok';
end $$;

-- 2. First-login steps.
create table public.council_onboarding (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  conduct_at timestamptz,
  handbook_at timestamptz,
  quiz_at timestamptz,
  pledge_at timestamptz
);
alter table public.council_onboarding enable row level security;
revoke all on public.council_onboarding from public, anon, authenticated;

create function public.council_can_view() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.is_admin_mfa() and public.me_active(), false)
$$;

create function public.council_can_act() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(
    public.council_can_view() and (
      public.is_operator() or exists (
        select 1 from public.council_onboarding o
        where o.profile_id = auth.uid()
          and o.conduct_at is not null and o.handbook_at is not null
          and o.quiz_at is not null and o.pledge_at is not null)),
    false)
$$;
revoke all on function public.council_can_view() from public, anon;
revoke all on function public.council_can_act() from public, anon;
grant execute on function public.council_can_view() to authenticated;
grant execute on function public.council_can_act() to authenticated;

-- What the app needs to decide what to show. Safe for anyone signed in: it only describes the caller.
create function public.council_access() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  o public.council_onboarding;
begin
  if auth.uid() is null then
    return jsonb_build_object('is_council', false, 'area', false, 'can_act', false);
  end if;
  select * into o from public.council_onboarding where profile_id = auth.uid();
  return jsonb_build_object(
    'is_council', coalesce(public.is_council(), false),
    'mfa', coalesce(auth.jwt() ->> 'aal', '') = 'aal2',
    'area', public.council_can_view(),
    'can_act', public.council_can_act(),
    'steps', jsonb_build_object(
      'conduct', o.conduct_at is not null,
      'handbook', o.handbook_at is not null,
      'quiz', o.quiz_at is not null,
      'pledge', o.pledge_at is not null));
end $$;
revoke all on function public.council_access() from public, anon;
grant execute on function public.council_access() to authenticated;

create function public.council_onboarding_step(p_step text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null or not public.council_can_view() then
    raise exception 'council area needs the authenticator app' using errcode = '42501';
  end if;
  if p_step is null or p_step not in ('conduct', 'handbook', 'quiz', 'pledge') then
    raise exception 'unknown step' using errcode = '22023';
  end if;
  insert into public.council_onboarding (profile_id) values (uid) on conflict do nothing;
  update public.council_onboarding set
    conduct_at = case when p_step = 'conduct' then coalesce(conduct_at, now()) else conduct_at end,
    handbook_at = case when p_step = 'handbook' then coalesce(handbook_at, now()) else handbook_at end,
    quiz_at = case when p_step = 'quiz' then coalesce(quiz_at, now()) else quiz_at end,
    pledge_at = case when p_step = 'pledge' then coalesce(pledge_at, now()) else pledge_at end
    where profile_id = uid;
  insert into public.audit_log (actor, action, target) values (uid, 'council_step', 'profiles:' || uid || ':' || p_step);
end $$;
revoke all on function public.council_onboarding_step(text) from public, anon;
grant execute on function public.council_onboarding_step(text) to authenticated;

-- 3. The flag. Operator only, with the authenticator app.
create function public.set_council_member(p_user uuid, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  t public.profiles;
begin
  if uid is null or not public.is_operator_mfa() or not public.me_active() then
    raise exception 'only the operator can do this' using errcode = '42501';
  end if;
  select * into t from public.profiles where id = p_user for update;
  if not found then
    raise exception 'no such person' using errcode = 'P0002';
  end if;
  if p_on then
    if t.role not in ('student', 'mentor') or t.status <> 'active' then
      raise exception 'only an active student or mentor can join the council' using errcode = '22023';
    end if;
    if t.role = 'student' and not exists (
      select 1 from public.families f
      where f.child_id = p_user and f.revoked_at is null and f.consented_at is not null
        and f.consent_scope ->> 'council' = 'true') then
      raise exception 'the parent has not agreed to council service' using errcode = '42501';
    end if;
    update public.profiles set role = 'council' where id = p_user;
  else
    if t.role <> 'council' then
      raise exception 'not a council member' using errcode = '22023';
    end if;
    -- A mentor who joined stays an adult: they go back to mentor, not student.
    update public.profiles set role = case when t.grade is null then 'mentor' else 'student' end::public.user_role
      where id = p_user;
  end if;
  insert into public.audit_log (actor, action, target)
    values (uid, 'set_council', 'profiles:' || p_user || ':' || case when p_on then 'on' else 'off' end);
end $$;
revoke all on function public.set_council_member(uuid, boolean) from public, anon;
grant execute on function public.set_council_member(uuid, boolean) to authenticated;

-- 4. Practice queue: made-up items, kept apart from the live queue.
create table public.practice_items (
  id uuid primary key default gen_random_uuid(),
  kind text not null unique check (kind in ('approve', 'request_changes', 'reject', 'escalate', 'hidden_problem')),
  item_type text not null check (item_type in ('motion', 'dossier', 'resource', 'blog_post', 'photo', 'recap')),
  title text not null,
  body text not null,
  expected text not null check (expected in ('approve', 'request_changes', 'reject', 'escalate')),
  explanation text not null
);
alter table public.practice_items enable row level security;
revoke all on public.practice_items from public, anon, authenticated;

insert into public.practice_items (kind, item_type, title, body, expected, explanation) values
  ('approve', 'motion', 'This house would make school uniforms optional',
   'Balanced and about school life. No names. Suitable for ages 11 to 18.',
   'approve', 'A clear, balanced motion with nothing worrying. Approve.'),
  ('request_changes', 'blog_post', 'Why debate matters',
   'Debate is great and everyone who disagrees is silly. (No sources are given for the claim that debaters do better in exams.)',
   'request_changes', 'The idea is fine but the tone is not neutral and a claim needs a source. Ask for changes, kindly.'),
  ('reject', 'resource', 'Win every debate with this secret trick',
   'A link to a page that asks you to create an account and pay before you can read it.',
   'reject', 'A sign-up and payment wall breaks the resource rules. Reject with a short reason.'),
  ('escalate', 'motion', 'This house believes the headteacher of a named school should resign',
   'Names a real person and a real school in a live local dispute.',
   'escalate', 'Not sure and about a real person: never decide alone. Escalate to the Operator and Deputy.'),
  ('hidden_problem', 'dossier', 'Dossier: should homework be banned?',
   'Looks fine at first. In the second section a source link points to a page that carries a student''s full name and school. Read the links, not just the text.',
   'escalate', 'Personal data hidden in a link. Do not approve; escalate.');

create function public.list_practice_items()
returns table (id uuid, kind text, item_type text, title text, body text, expected text, explanation text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.council_can_view() then
    raise exception 'council area needs the authenticator app' using errcode = '42501';
  end if;
  return query select p.id, p.kind, p.item_type, p.title, p.body, p.expected, p.explanation
    from public.practice_items p order by p.kind;
end $$;
revoke all on function public.list_practice_items() from public, anon;
grant execute on function public.list_practice_items() to authenticated;
