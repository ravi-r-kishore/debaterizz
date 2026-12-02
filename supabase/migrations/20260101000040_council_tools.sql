-- T-046e: council tools (COUNCIL-CONSOLE C-30 to C-36 settings parts, C-80 to C-82, C-101, C-103).
--   council_settings / council_set_setting   adjustable values with hard limits (slow mode, XP)
--   word_filter                              council adds words, only the Operator removes them
--   (blocked domains already work this way: council adds, Operator removes; tested here)
--   council_student_directory                display name, age band, debates, roles, badges. Nothing that identifies
--   council_recommend_student                a student is recommended to the Operator, who decides
--   ask_operator                             a request the council cannot carry out itself
--   weekly_council_summary                   the numbers for the Operator's weekly email (sending waits for H-5)
--   end_council_service                      year-end: the Operator removes the flag and gets a hand-over note
-- Everything here needs the authenticator app. Removals are Operator-only.

-- 1. Adjustable settings, with limits the council cannot widen. Starting values are settings,
-- so the Operator can change them (PRD 7: XP values are set in a settings table).
create table public.council_setting_bounds (
  key text primary key,
  label text not null,
  min_val integer not null,
  max_val integer not null,
  default_val integer not null check (default_val between min_val and max_val)
);
alter table public.council_setting_bounds enable row level security;
revoke all on public.council_setting_bounds from public, anon, authenticated;
grant select on public.council_setting_bounds to authenticated;
create policy council_setting_bounds_read on public.council_setting_bounds for select to authenticated
  using (public.council_can_view());

insert into public.council_setting_bounds (key, label, min_val, max_val, default_val) values
  ('chat_slow_mode_seconds', 'Chat slow mode in seconds (0 is off, otherwise 5 to 60)', 0, 60, 0),
  ('xp_signup', 'XP for signing up to a debate', 0, 50, 10),
  ('xp_speak', 'XP for speaking in a debate', 0, 50, 20),
  ('xp_feedback', 'XP for feedback received from a judge', 0, 50, 10),
  ('xp_watch', 'XP for watching a debate', 0, 50, 5),
  ('xp_motion', 'XP for an approved motion', 0, 50, 15),
  ('xp_dossier', 'XP for an approved dossier', 0, 50, 25);
-- No rows are seeded into settings: a missing row means the default above (council_settings shows it).

create function public.council_settings()
returns table (key text, label text, value integer, min_val integer, max_val integer, default_val integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.council_can_view() then
    raise exception 'only the council can see these settings' using errcode = '42501';
  end if;
  return query
    select b.key, b.label, coalesce((s.value #>> '{}')::int, b.default_val), b.min_val, b.max_val, b.default_val
    from public.council_setting_bounds b left join public.settings s on s.key = b.key
    order by b.key;
end $$;

create function public.council_set_setting(p_key text, p_value jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  b public.council_setting_bounds;
  v integer;
begin
  if auth.uid() is null or not public.council_can_act() then
    raise exception 'only the council can change settings' using errcode = '42501';
  end if;
  select * into b from public.council_setting_bounds where key = p_key;
  if not found then
    raise exception 'this setting is not one the council can change' using errcode = '22023';
  end if;
  if p_value is null or jsonb_typeof(p_value) <> 'number' or (p_value #>> '{}') !~ '^-?[0-9]{1,6}$' then
    raise exception 'the value must be a whole number' using errcode = '22023';
  end if;
  v := (p_value #>> '{}')::int;
  if v < b.min_val or v > b.max_val or (p_key = 'chat_slow_mode_seconds' and v between 1 and 4) then
    raise exception 'the value is outside the allowed limits' using errcode = '22023';
  end if;
  insert into public.settings (key, value, updated_by) values (p_key, to_jsonb(v), auth.uid())
    on conflict (key) do update set value = excluded.value, updated_by = excluded.updated_by, updated_at = now();
end $$;

-- 2. Word filter: the council adds, only the Operator removes. Read through a function.
create table public.word_filter (
  word text primary key check (word ~ '^[a-z0-9][a-z0-9 ]{0,38}[a-z0-9]$'),
  added_by uuid references public.profiles (id) on delete set null,
  added_at timestamptz not null default now()
);
alter table public.word_filter enable row level security;
revoke all on public.word_filter from public, anon, authenticated;

create function public.council_filter_list() returns table (word text, added_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.council_can_view() then
    raise exception 'only the council can see the word filter' using errcode = '42501';
  end if;
  return query select w.word, w.added_at from public.word_filter w order by w.word;
end $$;

create function public.council_filter_add(p_word text) returns void
language plpgsql security definer set search_path = '' as $$
declare v text := lower(btrim(coalesce(p_word, '')));
begin
  if auth.uid() is null or not public.council_can_act() then
    raise exception 'only the council can add words' using errcode = '42501';
  end if;
  if v !~ '^[a-z0-9][a-z0-9 ]{0,38}[a-z0-9]$' then
    raise exception 'a word is 2 to 40 letters, numbers or spaces' using errcode = '22023';
  end if;
  insert into public.word_filter (word, added_by) values (v, auth.uid()) on conflict do nothing;
  insert into public.audit_log (actor, action, target) values (auth.uid(), 'filter_add', 'word_filter');
end $$;

create function public.operator_filter_remove(p_word text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.is_operator_mfa() then
    raise exception 'only the operator can remove words' using errcode = '42501';
  end if;
  delete from public.word_filter where word = lower(btrim(coalesce(p_word, '')));
  insert into public.audit_log (actor, action, target) values (auth.uid(), 'filter_remove', 'word_filter');
end $$;

-- 3. Student directory. No real name, username, parent, photo, school or contact detail. The id is
-- an opaque profile id, used only to recommend someone.
create function public.council_student_directory(p_search text)
returns table (id uuid, display_name text, band text, debates_taken_part integer, roles text[], badges text[])
language plpgsql stable security definer set search_path = '' as $$
declare
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
begin
  if auth.uid() is null or not public.council_can_view() then
    raise exception 'only the council can open the directory' using errcode = '42501';
  end if;
  if v_search is not null then
    v_search := replace(replace(replace(left(v_search, 40), '\', '\\'), '%', '\%'), '_', '\_');
  end if;
  return query
    select p.id, p.display_name, p.band::text,
           (select count(distinct r.debate_id)::int from public.debate_roles r where r.user_id = p.id),
           coalesce((select array_agg(distinct r.role order by r.role) from public.debate_roles r where r.user_id = p.id), '{}'::text[]),
           coalesce((select array_agg(b.name order by b.name) from public.user_badges ub
                     join public.badges b on b.id = ub.badge_id where ub.user_id = p.id), '{}'::text[])
    from public.profiles p
    where p.role = 'student' and p.status = 'active'
      and (v_search is null or p.display_name ilike '%' || v_search || '%' escape '\')
    order by p.display_name
    limit 200;
end $$;

-- 4. Recommend a student for the council. The Operator decides; the parent's council consent is
-- checked when the flag is set (set_council_member).
create table public.council_recommendations (
  id bigint generated always as identity primary key,
  student_id uuid not null references public.profiles (id) on delete cascade,
  recommended_by uuid references public.profiles (id) on delete set null,
  note text not null check (char_length(note) between 1 and 500),
  created_at timestamptz not null default now(),
  closed_at timestamptz
);
alter table public.council_recommendations enable row level security;
revoke all on public.council_recommendations from public, anon, authenticated;
create unique index council_recommendations_one_open on public.council_recommendations (student_id) where closed_at is null;

create function public.council_recommend_student(p_student uuid, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if auth.uid() is null or not public.council_can_act() then
    raise exception 'only the council can recommend' using errcode = '42501';
  end if;
  if v_note is null or char_length(v_note) > 500 then
    raise exception 'a note of 1 to 500 characters is needed' using errcode = '22023';
  end if;
  if not exists (select 1 from public.profiles where id = p_student and role = 'student' and status = 'active') then
    raise exception 'only an active student can be recommended' using errcode = '22023';
  end if;
  if exists (select 1 from public.council_recommendations where student_id = p_student and closed_at is null) then
    raise exception 'this student is already recommended' using errcode = 'P0001';
  end if;
  insert into public.council_recommendations (student_id, recommended_by, note) values (p_student, auth.uid(), v_note);
  insert into public.audit_log (actor, action, target) values (auth.uid(), 'council_recommend', 'profiles:' || p_student);
end $$;

create function public.council_recommendations_open()
returns table (id bigint, student_id uuid, display_name text, note text, recommended_by_name text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.is_operator_mfa() then
    raise exception 'only the operator or deputy' using errcode = '42501';
  end if;
  return query
    select c.id, c.student_id, s.display_name, c.note, r.display_name, c.created_at
    from public.council_recommendations c
    join public.profiles s on s.id = c.student_id
    left join public.profiles r on r.id = c.recommended_by
    where c.closed_at is null order by c.created_at;
end $$;

create function public.council_recommendation_close(p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.is_operator_mfa() then
    raise exception 'only the operator or deputy' using errcode = '42501';
  end if;
  update public.council_recommendations set closed_at = now() where id = p_id and closed_at is null;
end $$;

-- 5. Ask the Operator. The council writes the request; only the Operator can act on it.
create table public.operator_requests (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('suspend', 'remove', 'data_request', 'other')),
  target_id uuid references public.profiles (id) on delete set null,
  asked_by uuid references public.profiles (id) on delete set null,
  note text not null check (char_length(note) between 1 and 500),
  status text not null default 'open' check (status in ('open', 'closed')),
  closing_note text check (char_length(closing_note) <= 500),
  created_at timestamptz not null default now(),
  closed_at timestamptz
);
alter table public.operator_requests enable row level security;
revoke all on public.operator_requests from public, anon, authenticated;

create function public.ask_operator(p_kind text, p_target uuid, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if auth.uid() is null or not public.council_can_act() then
    raise exception 'only the council can ask' using errcode = '42501';
  end if;
  if p_kind is null or p_kind not in ('suspend', 'remove', 'data_request', 'other') then
    raise exception 'unknown kind of request' using errcode = '22023';
  end if;
  if v_note is null or char_length(v_note) > 500 then
    raise exception 'a note of 1 to 500 characters is needed' using errcode = '22023';
  end if;
  if p_target is not null and not exists (select 1 from public.profiles where id = p_target) then
    raise exception 'no such person' using errcode = '22023';
  end if;
  insert into public.operator_requests (kind, target_id, asked_by, note) values (p_kind, p_target, auth.uid(), v_note);
  insert into public.audit_log (actor, action, target) values (auth.uid(), 'ask_operator', p_kind);
end $$;

create function public.my_operator_requests() returns table (id bigint, kind text, status text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.council_can_view() then
    raise exception 'only the council can see this' using errcode = '42501';
  end if;
  return query select r.id, r.kind, r.status, r.created_at from public.operator_requests r
    where r.asked_by = auth.uid() order by r.created_at desc limit 100;
end $$;

create function public.operator_requests_open()
returns table (id bigint, kind text, target_id uuid, target_name text, asked_by_name text, note text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.is_operator_mfa() then
    raise exception 'only the operator or deputy' using errcode = '42501';
  end if;
  return query
    select r.id, r.kind, r.target_id, t.display_name, a.display_name, r.note, r.created_at
    from public.operator_requests r
    left join public.profiles t on t.id = r.target_id
    left join public.profiles a on a.id = r.asked_by
    where r.status = 'open' order by r.created_at;
end $$;

create function public.operator_request_close(p_id bigint, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if auth.uid() is null or not public.is_operator_mfa() then
    raise exception 'only the operator or deputy' using errcode = '42501';
  end if;
  if char_length(coalesce(v_note, '')) > 500 then
    raise exception 'the note is too long' using errcode = '22023';
  end if;
  update public.operator_requests set status = 'closed', closing_note = v_note, closed_at = now()
    where id = p_id and status = 'open';
  if not found then
    raise exception 'no open request with that id' using errcode = 'P0002';
  end if;
  insert into public.audit_log (actor, action, target) values (auth.uid(), 'operator_request_close', 'operator_request:' || p_id);
end $$;

-- 6. Weekly numbers for the Operator's email. Counts only: no names, no item text.
create function public.weekly_council_summary(p_now timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_from timestamptz := p_now - interval '7 days';
begin
  if not (public.is_operator_mfa() or coalesce(auth.role(), '') = 'service_role') then
    raise exception 'only the operator or the scheduled job can do this' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'from', v_from, 'to', p_now,
    'items_reviewed', (select count(*)::int from public.review_items
      where state <> 'pending_review' and decided_at > v_from and decided_at <= p_now),
    'median_hours', coalesce((select round((percentile_cont(0.5) within group
        (order by extract(epoch from (decided_at - submitted_at)) / 3600))::numeric, 1)
      from public.review_items where state <> 'pending_review' and decided_at > v_from and decided_at <= p_now), 0),
    'hides', (select count(*)::int from public.report_actions where action = 'hide' and created_at > v_from and created_at <= p_now),
    'mutes', (select count(*)::int from public.report_actions where action = 'mute' and created_at > v_from and created_at <= p_now),
    'escalations',
      (select count(*)::int from public.report_actions where action = 'escalate' and created_at > v_from and created_at <= p_now)
      + (select count(*)::int from public.review_items where escalated_at > v_from and escalated_at <= p_now),
    'codes_issued', (select count(*)::int from public.invites where created_at > v_from and created_at <= p_now),
    'items_overdue', (select count(*)::int from public.review_items
      where state = 'pending_review' and submitted_at < p_now - interval '5 days'));
end $$;

-- 7. Year-end hand-over: take the flag away (Operator only, through set_council_member, which keeps
-- the student's work under their display name) and return a short note of what they still held.
create function public.end_council_service(p_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_claims integer;
  v_escalated integer;
  v_notes integer;
begin
  if auth.uid() is null or not public.is_operator_mfa() then
    raise exception 'only the operator can do this' using errcode = '42501';
  end if;
  select count(*)::int into v_claims from public.review_items
    where claimed_by = p_user and state = 'pending_review' and claimed_until > now();
  select count(*)::int into v_escalated from public.review_items
    where escalated_by = p_user and state = 'pending_review';
  select count(*)::int into v_notes from public.operator_requests where asked_by = p_user and status = 'open';
  perform public.set_council_member(p_user, false);
  update public.review_items set claimed_by = null, claimed_until = null where claimed_by = p_user;
  delete from public.council_onboarding where profile_id = p_user;
  return jsonb_build_object('held_claims', v_claims, 'open_escalations', v_escalated, 'open_requests', v_notes);
end $$;

-- 8. Grants.
revoke all on function public.council_settings() from public, anon;
revoke all on function public.council_set_setting(text, jsonb) from public, anon;
revoke all on function public.council_filter_list() from public, anon;
revoke all on function public.council_filter_add(text) from public, anon;
revoke all on function public.operator_filter_remove(text) from public, anon;
revoke all on function public.council_student_directory(text) from public, anon;
revoke all on function public.council_recommend_student(uuid, text) from public, anon;
revoke all on function public.council_recommendations_open() from public, anon;
revoke all on function public.council_recommendation_close(bigint) from public, anon;
revoke all on function public.ask_operator(text, uuid, text) from public, anon;
revoke all on function public.my_operator_requests() from public, anon;
revoke all on function public.operator_requests_open() from public, anon;
revoke all on function public.operator_request_close(bigint, text) from public, anon;
revoke all on function public.weekly_council_summary(timestamptz) from public, anon;
revoke all on function public.end_council_service(uuid) from public, anon;
grant execute on function public.council_settings() to authenticated;
grant execute on function public.council_set_setting(text, jsonb) to authenticated;
grant execute on function public.council_filter_list() to authenticated;
grant execute on function public.council_filter_add(text) to authenticated;
grant execute on function public.operator_filter_remove(text) to authenticated;
grant execute on function public.council_student_directory(text) to authenticated;
grant execute on function public.council_recommend_student(uuid, text) to authenticated;
grant execute on function public.council_recommendations_open() to authenticated;
grant execute on function public.council_recommendation_close(bigint) to authenticated;
grant execute on function public.ask_operator(text, uuid, text) to authenticated;
grant execute on function public.my_operator_requests() to authenticated;
grant execute on function public.operator_requests_open() to authenticated;
grant execute on function public.operator_request_close(bigint, text) to authenticated;
grant execute on function public.weekly_council_summary(timestamptz) to authenticated, service_role;
grant execute on function public.end_council_service(uuid) to authenticated;
