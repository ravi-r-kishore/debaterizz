-- T-093c: data requests and erasure (OPERATOR-CONSOLE O-50 to O-58). Data side; screens follow.
--  request_open / request_list / request_acknowledge   the log, with a 30-day due date (setting requests.due_days)
--  request_access_export      the same data as the dashboard export, for a parent who cannot use the dashboard
--  request_correct_school     the only field the Operator may correct (the parent changes name and grade)
--  request_withdraw_consent   locks the account now; deletion follows in 30 days unless restored
--  request_erase_start        starts an erasure; the second adult confirms through staff_confirm
--  request_close              done or refused, with a note
--  erase_subject              profile, family link, logins and chat go; reasons and notes about the person are cleared;
--                             only a minimal tombstone stays (hashed id, consent versions, date, request number)
--  staff_maintenance          now also writes notices: not acknowledged in 2 days, due within 5 days
-- Every client function needs a seat holder with the authenticator app (require_seat). The tombstone contents
-- and the 30-day due date are CONFIRM items for the lawyer (H-19).

alter table public.staff_mail_queue drop constraint staff_mail_queue_template_check;
alter table public.staff_mail_queue add constraint staff_mail_queue_template_check check (template in
  ('account_locked', 'account_unlocked', 'account_removed', 'account_deleted', 'account_restored', 'email_change_notice',
   'request_acknowledged', 'data_corrected', 'consent_withdrawn'));

alter table public.staff_notices drop constraint staff_notices_kind_check;
alter table public.staff_notices add constraint staff_notices_kind_check
  check (kind in ('overdue_review', 'escalated_review', 'escalated_report', 'stale_hide', 'operator_away',
                  'request_ack_late', 'request_due_soon'));

create table public.data_requests (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('access', 'correction', 'erasure', 'withdraw_consent', 'complaint')),
  received_at timestamptz not null default now(),
  due_at timestamptz not null,
  parent_id uuid references public.profiles (id) on delete set null,
  child_id uuid,
  identity_check text not null check (identity_check in ('registered_email', 'o39_checks')),
  status text not null default 'open' check (status in ('open', 'acknowledged', 'done', 'refused')),
  ack_at timestamptz,
  handled_by uuid references public.profiles (id) on delete set null,
  closed_at timestamptz,
  note text check (char_length(note) <= 500),
  outcome text check (char_length(outcome) <= 500)
);
alter table public.data_requests enable row level security;
revoke all on public.data_requests from public, anon, authenticated;

create table public.erasure_tombstones (
  id bigint generated always as identity primary key,
  request_id bigint,
  subject_hash text not null,
  consent_versions text[] not null default '{}',
  first_consented_at timestamptz,
  erased_at timestamptz not null default now()
);
alter table public.erasure_tombstones enable row level security;
revoke all on public.erasure_tombstones from public, anon, authenticated;

alter table public.staff_actions add column data_request_id bigint;

-- ---------- the export, shared by the dashboard and the Operator ----------
create function public.child_export_json(p_child uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  j jsonb;
  md text;
  prof public.profiles;
begin
  select * into prof from public.profiles where id = p_child;
  if not found then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  j := jsonb_build_object(
    'exported_at', now(),
    'profile', jsonb_build_object('display_name', prof.display_name, 'grade', prof.grade,
                 'school', prof.school_text, 'status', prof.status, 'joined', prof.created_at),
    'consent', (select coalesce(jsonb_agg(jsonb_build_object('version', c.version, 'scope', c.scope,
                 'given_at', c.given_at, 'revoked_at', c.revoked_at) order by c.given_at), '[]')
                from public.consents c where c.child_id = p_child),
    'xp_events', (select coalesce(jsonb_agg(jsonb_build_object('kind', e.kind, 'points', e.points, 'at', e.at) order by e.at), '[]')
                from public.xp_events e where e.user_id = p_child),
    'badges', (select coalesce(jsonb_agg(jsonb_build_object('badge', b.badge_id, 'awarded_at', b.awarded_at)), '[]')
                from public.user_badges b where b.user_id = p_child),
    'debate_roles', (select coalesce(jsonb_agg(jsonb_build_object('debate', r.debate_id, 'role', r.role, 'side', r.side, 'position', r.position)), '[]')
                from public.debate_roles r where r.user_id = p_child),
    'signups', (select coalesce(jsonb_agg(jsonb_build_object('debate', s.debate_id, 'status', s.status, 'at', s.created_at)), '[]')
                from public.signups s where s.user_id = p_child),
    'feedback_received', (select coalesce(jsonb_agg(jsonb_build_object('debate', s.debate_id, 'style', s.style,
                 'content', s.content, 'strategy', s.strategy, 'feedback', s.feedback)), '[]')
                from public.scores s where s.speaker_id = p_child
                  and exists (select 1 from public.results r where r.debate_id = s.debate_id and r.published_at is not null)),
    'chat_messages', (select coalesce(jsonb_agg(jsonb_build_object('debate', m.debate_id, 'text', m.text, 'at', m.at) order by m.at), '[]')
                from public.chat_messages m where m.user_id = p_child),
    'links', (select coalesce(jsonb_agg(jsonb_build_object('debate', l.debate_id, 'title', l.title, 'url', l.url)), '[]')
                from public.links l where l.user_id = p_child),
    'dossiers', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'status', d.status, 'body', d.body_md, 'updated_at', d.updated_at)), '[]')
                from public.dossiers d where d.author_id = p_child),
    'blog_posts', (select coalesce(jsonb_agg(jsonb_build_object('title', b.title, 'status', b.status, 'body', b.body_md)), '[]')
                from public.blog_posts b where b.author_id = p_child),
    'motions_suggested', (select coalesce(jsonb_agg(jsonb_build_object('text', m.text, 'status', m.status)), '[]')
                from public.motions m where m.submitted_by = p_child),
    'topic_votes', (select coalesce(jsonb_agg(jsonb_build_object('motion', v.motion_id, 'at', v.at)), '[]')
                from public.topic_votes v where v.user_id = p_child),
    'audience_polls', (select coalesce(jsonb_agg(jsonb_build_object('debate', p.debate_id, 'phase', p.phase, 'vote', p.vote, 'at', p.at)), '[]')
                from public.polls p where p.user_id = p_child)
  );
  md := '# Data held about ' || prof.display_name || E'\n\n'
    || 'Exported on ' || to_char(now() at time zone 'Asia/Kolkata', 'YYYY-MM-DD') || E' (IST).\n\n'
    || '- Grade: ' || coalesce(prof.grade::text, 'not set') || E'\n'
    || '- Joined: ' || to_char(prof.created_at, 'YYYY-MM-DD') || E'\n'
    || '- XP events: ' || jsonb_array_length(j -> 'xp_events') || E'\n'
    || '- Badges: ' || jsonb_array_length(j -> 'badges') || E'\n'
    || '- Debates joined: ' || jsonb_array_length(j -> 'debate_roles') || E'\n'
    || '- Chat messages: ' || jsonb_array_length(j -> 'chat_messages') || E'\n'
    || '- Dossiers: ' || jsonb_array_length(j -> 'dossiers') || E'\n\n'
    || E'The full details are in export.json. Judges and other students are not named in this export.\n';
  return j || jsonb_build_object('markdown', md);
end $$;
revoke all on function public.child_export_json(uuid) from public, anon, authenticated;

-- The dashboard export keeps its checks and its audit entry; the body now lives in child_export_json.
create or replace function public.parent_export_child(p_child uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.parent_owns_child(auth.uid(), p_child) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  perform public.audit_parent_action(auth.uid(), 'export_child', 'profiles:' || p_child::text);
  return public.child_export_json(p_child);
end $$;

-- ---------- history may be cleared of reasons on erasure, and only then ----------
create or replace function public.account_events_append_only() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and current_setting('app.erasing', true) = '1'
     and new.id = old.id and new.subject = old.subject and new.kind = old.kind and new.at = old.at
     and new.actor is not distinct from old.actor and new.reason is null and new.detail is null then
    return new;
  end if;
  raise exception 'account history cannot be changed' using errcode = '42501';
end $$;

-- ---------- erasure ----------
create function public.erase_subject(p_subject uuid, p_request bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  -- the minimal record: a hashed id, the consent versions, the first consent date, the request number
  insert into public.erasure_tombstones (request_id, subject_hash, consent_versions, first_consented_at)
    select p_request, encode(sha256(convert_to(p_subject::text, 'UTF8')), 'hex'),
           coalesce(array_agg(distinct c.version), '{}'), min(c.given_at)
    from public.consents c where c.child_id = p_subject;
  -- reasons and notes written about the person go; the fact that something happened stays
  perform set_config('app.erasing', '1', true);
  update public.account_events set reason = null, detail = null where subject = p_subject;
  perform set_config('app.erasing', '', true);
  update public.lookup_reasons set reason = '(cleared on erasure)' where subject = p_subject;
  delete from public.staff_actions where subject = p_subject;
  delete from public.staff_mail_queue where to_user = p_subject;
  update public.data_requests set child_id = null where child_id = p_subject;
  perform public.retention_delete_account(p_subject);
end $$;
revoke all on function public.erase_subject(uuid, bigint) from public, anon, authenticated;

-- Same as T-093b, but delete_account now goes through erase_subject and closes the linked request.
create or replace function public.staff_confirm(p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  a public.staff_actions;
  days integer := coalesce((select case when jsonb_typeof(s.value) = 'number' then (s.value #>> '{}')::int end
                              from public.settings s where s.key = 'removal.days'), 30);
  v_notice uuid;
begin
  perform public.require_seat();
  select * into a from public.staff_actions where id = p_id for update;
  if not found or a.confirmed_at is not null or a.cancelled_at is not null then
    raise exception 'no such waiting request' using errcode = '22023';
  end if;
  if a.requested_by is not distinct from auth.uid() then
    raise exception 'a second adult must confirm' using errcode = '42501';
  end if;
  update public.staff_actions set confirmed_by = auth.uid(), confirmed_at = now() where id = p_id;
  if a.kind = 'remove_account' then
    update public.profiles set status = 'suspended' where id = a.subject;
    delete from public.account_locks where profile_id = a.subject;
    insert into public.account_removals (profile_id, delete_after) values (a.subject, now() + make_interval(days => days))
      on conflict (profile_id) do nothing;
    perform public.log_account_event(a.subject, 'removed', a.reason);
    perform public.queue_notice(a.subject, 'account_removed');
    update public.staff_actions set executed_at = now() where id = p_id;
  elsif a.kind = 'delete_account' then
    v_notice := public.notice_target(a.subject);
    perform public.log_account_event(a.subject, 'deleted', null, null);
    perform public.erase_subject(a.subject, a.data_request_id);
    if v_notice <> a.subject then
      insert into public.staff_mail_queue (to_user, template) values (v_notice, 'account_deleted');
    end if;
    if a.data_request_id is not null then
      update public.data_requests set status = 'done', closed_at = now(), handled_by = auth.uid(), outcome = 'Erased'
        where id = a.data_request_id;
    end if;
  else
    -- change_parent_email: the notice goes to the OLD address (the one still on file). The change itself is a service step.
    perform public.log_account_event(a.subject, 'email_change_approved', a.reason, array_to_string(a.checks, ','));
    insert into public.staff_mail_queue (to_user, template) values (a.subject, 'email_change_notice');
  end if;
end $$;

-- ---------- the log ----------
create function public.request_open(p_kind text, p_parent uuid, p_child uuid, p_identity text, p_note text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_id bigint;
  days integer := coalesce((select case when jsonb_typeof(s.value) = 'number' then (s.value #>> '{}')::int end
                              from public.settings s where s.key = 'requests.due_days'), 30);
begin
  perform public.require_seat();
  if p_kind not in ('access', 'correction', 'erasure', 'withdraw_consent', 'complaint') then
    raise exception 'unknown kind of request' using errcode = '22023';
  end if;
  if p_identity is null or p_identity not in ('registered_email', 'o39_checks') then
    raise exception 'say how the identity was checked' using errcode = '22023';
  end if;
  if not exists (select 1 from public.profiles where id = p_parent and role = 'parent') then
    raise exception 'the request must come from a parent account' using errcode = '22023';
  end if;
  if p_kind <> 'complaint' and p_child is null then
    raise exception 'say which child the request is about' using errcode = '22023';
  end if;
  if p_child is not null and not exists (select 1 from public.families where parent_id = p_parent and child_id = p_child) then
    raise exception 'that child does not belong to this parent' using errcode = '22023';
  end if;
  if char_length(coalesce(p_note, '')) > 500 then
    raise exception 'the note is too long' using errcode = '22023';
  end if;
  insert into public.data_requests (kind, due_at, parent_id, child_id, identity_check, note)
    values (p_kind, now() + make_interval(days => days), p_parent, p_child, p_identity, nullif(btrim(coalesce(p_note, '')), ''))
    returning id into v_id;
  insert into public.audit_log (actor, action, target) values (auth.uid(), 'request_opened', 'data_requests:' || v_id);
  return v_id;
end $$;

create function public.request_list()
returns table (id bigint, kind text, received_at timestamptz, due_at timestamptz, days_left integer, overdue boolean,
               identity_check text, status text, ack_at timestamptz, parent_id uuid, child_id uuid, handled_by uuid, note text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_seat();
  return query select r.id, r.kind, r.received_at, r.due_at, floor(extract(epoch from (r.due_at - now())) / 86400)::int,
      r.status in ('open', 'acknowledged') and r.due_at < now(), r.identity_check, r.status, r.ack_at,
      r.parent_id, r.child_id, r.handled_by, r.note
    from public.data_requests r order by (r.status in ('done', 'refused')), r.due_at, r.id limit 500;
end $$;

-- A request that is still open (not done or refused) of the kind the step needs.
create function public.open_request_of(p_id bigint, p_kind text) returns public.data_requests
language plpgsql security definer set search_path = '' as $$
declare
  r public.data_requests;
begin
  select * into r from public.data_requests where id = p_id for update;
  if not found or r.kind <> p_kind or r.status not in ('open', 'acknowledged') then
    raise exception 'no open % request with that number', p_kind using errcode = '22023';
  end if;
  return r;
end $$;
revoke all on function public.open_request_of(bigint, text) from public, anon, authenticated;

create function public.request_acknowledge(p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_seat();
  update public.data_requests set status = 'acknowledged', ack_at = now(), handled_by = auth.uid()
    where id = p_id and status = 'open';
  if not found then
    raise exception 'no open request with that number' using errcode = '22023';
  end if;
  insert into public.staff_mail_queue (to_user, template)
    select parent_id, 'request_acknowledged' from public.data_requests where id = p_id and parent_id is not null;
end $$;

create function public.request_access_export(p_id bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  r public.data_requests;
begin
  perform public.require_seat();
  r := public.open_request_of(p_id, 'access');
  if r.child_id is null then
    raise exception 'no child on this request' using errcode = '22023';
  end if;
  insert into public.lookup_reasons (actor, subject, reason)
    values (auth.uid(), r.child_id, 'Data request #' || p_id || ': access export');
  insert into public.audit_log (actor, action, target) values (auth.uid(), 'request_access_export', 'data_requests:' || p_id);
  return public.child_export_json(r.child_id);
end $$;

create function public.request_correct_school(p_id bigint, p_school text, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.data_requests;
  why text;
  s text := btrim(coalesce(p_school, ''));
begin
  perform public.require_seat();
  why := public.clean_reason(p_reason, 10, 300);
  r := public.open_request_of(p_id, 'correction');
  if char_length(s) not between 1 and 80 then
    raise exception 'the school text must be 1 to 80 characters' using errcode = '22023';
  end if;
  update public.profiles set school_text = s where id = r.child_id;
  perform public.log_account_event(r.child_id, 'corrected_school', why, 'request ' || p_id);
  insert into public.staff_mail_queue (to_user, template) values (r.parent_id, 'data_corrected');
end $$;

create function public.request_withdraw_consent(p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.data_requests;
  days integer := coalesce((select case when jsonb_typeof(s.value) = 'number' then (s.value #>> '{}')::int end
                              from public.settings s where s.key = 'removal.days'), 30);
begin
  perform public.require_seat();
  r := public.open_request_of(p_id, 'withdraw_consent');
  if not exists (select 1 from public.profiles where id = r.child_id and role = 'student') then
    raise exception 'no such child account' using errcode = '22023';
  end if;
  update public.families set revoked_at = now() where child_id = r.child_id and revoked_at is null;
  update public.consents set revoked_at = now() where child_id = r.child_id and revoked_at is null;
  update public.profiles set status = 'suspended' where id = r.child_id;
  delete from public.account_locks where profile_id = r.child_id;
  insert into public.account_removals (profile_id, delete_after) values (r.child_id, now() + make_interval(days => days))
    on conflict (profile_id) do nothing;
  perform public.log_account_event(r.child_id, 'consent_withdrawn', null, 'request ' || p_id);
  insert into public.staff_mail_queue (to_user, template) values (r.parent_id, 'consent_withdrawn');
  update public.data_requests set status = 'done', closed_at = now(), handled_by = auth.uid(),
    outcome = 'Account locked; deletion follows unless restored' where id = p_id;
end $$;

create function public.request_erase_start(p_id bigint) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  r public.data_requests;
  v_action bigint;
begin
  perform public.require_seat();
  r := public.open_request_of(p_id, 'erasure');
  if r.child_id is null or not exists (select 1 from public.profiles where id = r.child_id and role in ('student', 'mentor')) then
    raise exception 'no such account' using errcode = '22023';
  end if;
  begin
    insert into public.staff_actions (kind, subject, requested_by, reason, basis, data_request_id)
      values ('delete_account', r.child_id, auth.uid(), 'Erasure request #' || p_id, 'parent_request', p_id)
      returning id into v_action;
  exception when unique_violation then
    raise exception 'an erasure for this account is already waiting for the second adult' using errcode = '22023';
  end;
  perform public.log_account_event(r.child_id, 'delete_account_requested', null, 'request ' || p_id);
  return v_action;
end $$;

create function public.request_close(p_id bigint, p_outcome text, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  n text;
begin
  perform public.require_seat();
  if p_outcome not in ('done', 'refused') then
    raise exception 'the outcome is done or refused' using errcode = '22023';
  end if;
  n := public.clean_reason(p_note, 10, 500);
  update public.data_requests set status = p_outcome, closed_at = now(), handled_by = auth.uid(), outcome = n
    where id = p_id and status in ('open', 'acknowledged');
  if not found then
    raise exception 'no open request with that number' using errcode = '22023';
  end if;
  insert into public.audit_log (actor, action, target) values (auth.uid(), 'request_closed', 'data_requests:' || p_id);
end $$;

-- ---------- nightly: same as T-093b plus reminders ----------
create or replace function public.staff_maintenance(p_at timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  x record;
  v_unlocked integer := 0;
  v_purged integer := 0;
  v_flagged integer := 0;
  n integer;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'only the scheduled job can do this' using errcode = '42501';
  end if;
  for x in select profile_id from public.account_locks where until_date is not null and until_date <= p_at::date loop
    update public.profiles set status = 'active' where id = x.profile_id;
    delete from public.account_locks where profile_id = x.profile_id;
    insert into public.account_events (subject, kind, reason) values (x.profile_id, 'unlocked', 'The lock reached its end date');
    perform public.queue_notice(x.profile_id, 'account_unlocked');
    v_unlocked := v_unlocked + 1;
  end loop;
  for x in select profile_id from public.account_removals where delete_after <= p_at loop
    insert into public.account_events (subject, kind, reason) values (x.profile_id, 'purged', 'Kept for the appeal period, then deleted');
    perform public.erase_subject(x.profile_id, null);
    v_purged := v_purged + 1;
  end loop;
  -- data requests: acknowledge within 2 days, finish within the due date (O-57). Notices carry no names.
  with ins as (
    insert into public.staff_notices (to_profile, kind, ref, body)
    select s.profile_id, 'request_ack_late', r.id::text, 'A data request has waited over 2 days without an acknowledgement.'
    from public.data_requests r cross join public.staff_seats s
    where r.status = 'open' and r.received_at < p_at - interval '2 days'
    on conflict (to_profile, kind, ref) do nothing
    returning 1)
  select count(*)::int into n from ins;
  v_flagged := v_flagged + n;
  with ins as (
    insert into public.staff_notices (to_profile, kind, ref, body)
    select s.profile_id, 'request_due_soon', r.id::text, 'A data request is due within 5 days.'
    from public.data_requests r cross join public.staff_seats s
    where r.status in ('open', 'acknowledged') and r.due_at < p_at + interval '5 days'
    on conflict (to_profile, kind, ref) do nothing
    returning 1)
  select count(*)::int into n from ins;
  v_flagged := v_flagged + n;
  return jsonb_build_object('unlocked', v_unlocked, 'purged', v_purged, 'flagged', v_flagged);
end $$;

-- ---------- the Today card (replaces T-093a's null) ----------
create or replace function public.operator_today() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
begin
  perform public.require_seat();
  return jsonb_build_object(
    'pending_families', (select count(*)::int from public.profiles where role = 'parent' and status = 'pending'),
    'pending_oldest_hours', coalesce((select (extract(epoch from (now() - min(created_at))) / 3600)::int
      from public.profiles where role = 'parent' and status = 'pending'), 0),
    'escalations', (select count(*)::int from public.review_items where state = 'pending_review' and escalated_at is not null),
    'escalations_oldest_hours', coalesce((select (extract(epoch from (now() - min(escalated_at))) / 3600)::int
      from public.review_items where state = 'pending_review' and escalated_at is not null), 0),
    'hidden', (select count(*)::int from public.report_actions where action in ('hide', 'mute') and reviewed_at is null),
    'hidden_oldest_hours', coalesce((select (extract(epoch from (now() - min(created_at))) / 3600)::int
      from public.report_actions where action in ('hide', 'mute') and reviewed_at is null), 0),
    'data_requests', (select count(*)::int from public.data_requests where status in ('open', 'acknowledged')),
    'data_requests_due_days', (select floor(extract(epoch from (min(due_at) - now())) / 86400)::int
      from public.data_requests where status in ('open', 'acknowledged')),
    'mentor_applications', (select count(*)::int from public.mentor_applications where decision is null),
    'reports_over_48h', (select count(*)::int from public.reports where status = 'open' and created_at < now() - interval '48 hours'),
    'council_active', (select count(*)::int from public.profiles p left join public.council_onboarding o on o.profile_id = p.id
      where p.role = 'council' and p.status = 'active' and (o.away_until is null or o.away_until < current_date)),
    'council_total', (select count(*)::int from public.profiles where role = 'council' and status = 'active'),
    'away', jsonb_build_object(
      'me', (select away_until from public.staff_seats where profile_id = uid and away_until >= current_date),
      'other', (select away_until from public.staff_seats where profile_id <> uid and away_until >= current_date limit 1)),
    'health', jsonb_build_object(
      'db_bytes', pg_database_size(current_database()),
      'monthly_active', (select count(*)::int from public.profiles where last_active_at > now() - interval '30 days'),
      'realtime_messages', null,
      'emails_today', (select count(*)::int from public.email_sends where sent_at >= date_trunc('day', now())),
      'builds', null,
      'last_backup', (select at from public.system_heartbeats where kind = 'backup'),
      'last_keepalive', (select at from public.system_heartbeats where kind = 'keepalive')));
end $$;

revoke all on function public.request_open(text, uuid, uuid, text, text) from public, anon;
revoke all on function public.request_list() from public, anon;
revoke all on function public.request_acknowledge(bigint) from public, anon;
revoke all on function public.request_access_export(bigint) from public, anon;
revoke all on function public.request_correct_school(bigint, text, text) from public, anon;
revoke all on function public.request_withdraw_consent(bigint) from public, anon;
revoke all on function public.request_erase_start(bigint) from public, anon;
revoke all on function public.request_close(bigint, text, text) from public, anon;
grant execute on function public.request_open(text, uuid, uuid, text, text) to authenticated;
grant execute on function public.request_list() to authenticated;
grant execute on function public.request_acknowledge(bigint) to authenticated;
grant execute on function public.request_access_export(bigint) to authenticated;
grant execute on function public.request_correct_school(bigint, text, text) to authenticated;
grant execute on function public.request_withdraw_consent(bigint) to authenticated;
grant execute on function public.request_erase_start(bigint) to authenticated;
grant execute on function public.request_close(bigint, text, text) to authenticated;
