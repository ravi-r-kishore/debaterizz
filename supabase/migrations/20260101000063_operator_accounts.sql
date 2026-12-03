-- T-093b: Operator accounts (OPERATOR-CONSOLE O-31 to O-39). Data side; screens follow.
--  account_search / account_page     lookup with a reason (each result is written to the lookup log)
--  account_lock / account_unlock     stop and restore a child's or mentor's login, reason required, parent queued a notice
--  remove_from_debate                take someone off a roster, reason required (council cannot)
--  staff_request / staff_confirm / staff_cancel / staff_pending   the two-adult rule
--      kinds: remove_account (kept 30 days), delete_account (now; parent asked or the law requires),
--             change_parent_email (lost-inbox recovery: two different checks, notice to the OLD email)
--  add_appeal_note / restore_removed the appeal outcome
--  staff_maintenance(at)             nightly (service role): ends timed locks, purges removals after 30 days
-- The operator never changes a child's password, consent or name: nothing here does, and the tables stay closed.
-- Mail is queued by template and recipient only (staff_mail_queue); sending waits on H-5. No names, no text.
-- The email change itself is applied by a service-role step later (waits on a live project): the request stops at "approved".

create table public.account_events (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  subject uuid not null,
  kind text not null,
  actor uuid references public.profiles (id) on delete set null,
  reason text check (char_length(reason) <= 500),
  detail text check (char_length(detail) <= 200)
);
alter table public.account_events enable row level security;
revoke all on public.account_events from public, anon, authenticated;
create index account_events_subject_idx on public.account_events (subject, at desc);
create function public.account_events_append_only() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'account history cannot be changed' using errcode = '42501';
end $$;
create trigger account_events_no_edit before update or delete on public.account_events
  for each row execute function public.account_events_append_only();

create table public.account_locks (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  locked_by uuid references public.profiles (id) on delete set null,
  locked_at timestamptz not null default now(),
  until_date date,
  reason text not null
);
alter table public.account_locks enable row level security;
revoke all on public.account_locks from public, anon, authenticated;

create table public.account_removals (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  removed_at timestamptz not null default now(),
  delete_after timestamptz not null
);
alter table public.account_removals enable row level security;
revoke all on public.account_removals from public, anon, authenticated;

create table public.staff_mail_queue (
  id bigint generated always as identity primary key,
  to_user uuid not null,
  template text not null check (template in
    ('account_locked', 'account_unlocked', 'account_removed', 'account_deleted', 'account_restored', 'email_change_notice')),
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
alter table public.staff_mail_queue enable row level security;
revoke all on public.staff_mail_queue from public, anon, authenticated;

create table public.staff_actions (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('remove_account', 'delete_account', 'change_parent_email')),
  subject uuid not null,
  requested_by uuid references public.profiles (id) on delete set null,
  reason text not null check (char_length(reason) between 10 and 300),
  basis text check (basis in ('parent_request', 'legal_requirement')),
  checks text[],
  requested_at timestamptz not null default now(),
  confirmed_by uuid references public.profiles (id) on delete set null,
  confirmed_at timestamptz,
  cancelled_at timestamptz,
  executed_at timestamptz
);
alter table public.staff_actions enable row level security;
revoke all on public.staff_actions from public, anon, authenticated;
create unique index staff_actions_one_open on public.staff_actions (kind, subject)
  where confirmed_at is null and cancelled_at is null;

-- ---------- helpers (not callable by clients) ----------
create function public.clean_reason(p_reason text, p_min integer, p_max integer) returns text
language plpgsql immutable set search_path = '' as $$
declare
  r text := btrim(coalesce(p_reason, ''));
begin
  if char_length(r) < p_min or char_length(r) > p_max then
    raise exception 'give a reason of % to % characters', p_min, p_max using errcode = 'P0001';
  end if;
  return r;
end $$;

-- Who is told: the parent for a child, the person for a mentor.
create function public.notice_target(p_subject uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select f.parent_id from public.families f where f.child_id = p_subject order by f.consented_at nulls last limit 1),
    p_subject)
$$;

create function public.queue_notice(p_subject uuid, p_template text) returns void
language sql security definer set search_path = '' as $$
  insert into public.staff_mail_queue (to_user, template) values (public.notice_target(p_subject), p_template)
$$;

create function public.log_account_event(p_subject uuid, p_kind text, p_reason text, p_detail text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.account_events (subject, kind, actor, reason, detail) values (p_subject, p_kind, auth.uid(), p_reason, p_detail);
  insert into public.audit_log (actor, action, target) values (auth.uid(), p_kind, 'profiles:' || p_subject::text);
end $$;

revoke all on function public.clean_reason(text, integer, integer) from public, anon, authenticated;
revoke all on function public.notice_target(uuid) from public, anon, authenticated;
revoke all on function public.queue_notice(uuid, text) from public, anon, authenticated;
revoke all on function public.log_account_event(uuid, text, text, text) from public, anon, authenticated;

-- ---------- lookup ----------
create function public.account_search(p_query text, p_reason text)
returns table (id uuid, display_name text, role text, status text, grade smallint)
language plpgsql security definer set search_path = '' as $$
declare
  q text := btrim(coalesce(p_query, ''));
  r text;
  ids uuid[];
begin
  perform public.require_seat();
  r := public.clean_reason(p_reason, 10, 300);
  if char_length(q) < 2 then
    raise exception 'type at least 2 characters' using errcode = '22023';
  end if;
  select coalesce(array_agg(s.id), '{}') into ids from (
    select p.id from public.profiles p
    where p.display_name ilike '%' || public.like_escape(q) || '%'
       or exists (select 1 from auth.users u where u.id = p.id and p.role = 'parent' and lower(u.email) = lower(q))
    order by p.display_name limit 20) s;
  insert into public.lookup_reasons (actor, subject, reason) select auth.uid(), f, r from unnest(ids) f;
  insert into public.audit_log (actor, action, target) values (auth.uid(), 'lookup_search', null);
  return query select p.id, p.display_name, p.role::text, p.status::text, p.grade
    from public.profiles p where p.id = any (ids) order by p.display_name;
end $$;

-- Status, band, role, consent records, photo, last log-in and past actions. No chat and no activity trail (O-32).
create function public.account_page(p_subject uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles;
begin
  perform public.record_lookup(p_subject, p_reason);
  select * into p from public.profiles where id = p_subject;
  if not found then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  return jsonb_build_object(
    'id', p.id, 'display_name', p.display_name, 'role', p.role, 'status', p.status,
    'grade', p.grade, 'band', p.band, 'school_text', p.school_text,
    'photo', case when p.photo_url is null then 'none' when p.photo_approved then 'approved' else 'waiting' end,
    'last_active_at', p.last_active_at,
    'lock', (select jsonb_build_object('reason', l.reason, 'until', l.until_date, 'at', l.locked_at)
             from public.account_locks l where l.profile_id = p.id),
    'removal', (select jsonb_build_object('removed_at', r.removed_at, 'delete_after', r.delete_after)
                from public.account_removals r where r.profile_id = p.id),
    'consents', coalesce((select jsonb_agg(jsonb_build_object('version', c.version, 'given_at', c.given_at, 'revoked_at', c.revoked_at)
                          order by c.given_at desc)
                          from public.consents c where c.child_id = p.id or c.parent_id = p.id), '[]'::jsonb),
    'events', coalesce((select jsonb_agg(jsonb_build_object('kind', e.kind, 'at', e.at, 'reason', e.reason) order by e.at desc)
                        from (select * from public.account_events where subject = p.id order by at desc limit 50) e), '[]'::jsonb));
end $$;

-- ---------- lock and unlock ----------
create function public.account_lock(p_subject uuid, p_reason text, p_until date) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r text;
  p public.profiles;
begin
  perform public.require_seat();
  r := public.clean_reason(p_reason, 10, 300);
  select * into p from public.profiles where id = p_subject for update;
  if not found then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  if p.role not in ('student', 'mentor') then
    raise exception 'only a child or mentor account can be locked here' using errcode = '22023';
  end if;
  if p.status <> 'active' then
    raise exception 'the account is not active' using errcode = '22023';
  end if;
  if p_until is not null and p_until <= current_date then
    raise exception 'the end date must be after today' using errcode = '22023';
  end if;
  update public.profiles set status = 'suspended' where id = p_subject;
  insert into public.account_locks (profile_id, locked_by, until_date, reason) values (p_subject, auth.uid(), p_until, r);
  perform public.log_account_event(p_subject, 'locked', r, p_until::text);
  perform public.queue_notice(p_subject, 'account_locked');
end $$;

create function public.account_unlock(p_subject uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r text;
begin
  perform public.require_seat();
  r := public.clean_reason(p_reason, 10, 300);
  if not exists (select 1 from public.account_locks where profile_id = p_subject) then
    raise exception 'the account is not locked' using errcode = '22023';
  end if;
  update public.profiles set status = 'active' where id = p_subject;
  delete from public.account_locks where profile_id = p_subject;
  perform public.log_account_event(p_subject, 'unlocked', r);
  perform public.queue_notice(p_subject, 'account_unlocked');
end $$;

create function public.remove_from_debate(p_debate uuid, p_subject uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r text;
begin
  perform public.require_seat();
  r := public.clean_reason(p_reason, 10, 300);
  delete from public.debate_roles where debate_id = p_debate and user_id = p_subject;
  delete from public.signups where debate_id = p_debate and user_id = p_subject;
  perform public.log_account_event(p_subject, 'removed_from_debate', r, p_debate::text);
end $$;

-- ---------- the two-adult rule ----------
create function public.staff_request(p_kind text, p_subject uuid, p_reason text, p_basis text, p_checks text[]) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  r text;
  p public.profiles;
  v_id bigint;
begin
  perform public.require_seat();
  r := public.clean_reason(p_reason, 10, 300);
  if p_kind not in ('remove_account', 'delete_account', 'change_parent_email') then
    raise exception 'unknown request' using errcode = '22023';
  end if;
  select * into p from public.profiles where id = p_subject;
  if not found then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  if p_kind in ('remove_account', 'delete_account') and p.role not in ('student', 'mentor') then
    raise exception 'only a child or mentor account can be removed here' using errcode = '22023';
  end if;
  if p_kind = 'delete_account' and p_basis is distinct from 'parent_request' and p_basis is distinct from 'legal_requirement' then
    raise exception 'say whether the parent asked or the law requires it' using errcode = '22023';
  end if;
  if p_kind = 'change_parent_email' then
    if p.role <> 'parent' then
      raise exception 'only a parent account' using errcode = '22023';
    end if;
    if p_checks is null
       or (select count(distinct c) from unnest(p_checks) c) < 2
       or exists (select 1 from unnest(p_checks) c
                  where c not in ('known_by_operator', 'coordinator_confirmed', 'code_sent_to_old_email')) then
      raise exception 'two different checks are needed' using errcode = '22023';
    end if;
  end if;
  begin
    insert into public.staff_actions (kind, subject, requested_by, reason, basis, checks)
      values (p_kind, p_subject, auth.uid(), r, case when p_kind = 'delete_account' then p_basis end,
              case when p_kind = 'change_parent_email' then (select array_agg(distinct c) from unnest(p_checks) c) end)
      returning id into v_id;
  exception when unique_violation then
    raise exception 'a request for this account is already waiting' using errcode = '22023';
  end;
  perform public.log_account_event(p_subject, p_kind || '_requested', r);
  return v_id;
end $$;

create function public.staff_pending()
returns table (id bigint, kind text, subject uuid, subject_name text, reason text, requested_at timestamptz, mine boolean, checks text[])
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_seat();
  return query select a.id, a.kind, a.subject, p.display_name, a.reason, a.requested_at, a.requested_by = auth.uid(), a.checks
    from public.staff_actions a left join public.profiles p on p.id = a.subject
    where a.confirmed_at is null and a.cancelled_at is null order by a.requested_at;
end $$;

create function public.staff_cancel(p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_seat();
  update public.staff_actions set cancelled_at = now() where id = p_id and confirmed_at is null and cancelled_at is null;
  if not found then
    raise exception 'no such waiting request' using errcode = '22023';
  end if;
  insert into public.audit_log (actor, action, target) values (auth.uid(), 'staff_request_cancelled', 'staff_actions:' || p_id);
end $$;

-- The second adult confirms. The same adult never can, and nothing happens before this.
create function public.staff_confirm(p_id bigint) returns void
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
    perform public.log_account_event(a.subject, 'deleted', null, a.basis);
    perform public.retention_delete_account(a.subject);
    if v_notice <> a.subject then
      insert into public.staff_mail_queue (to_user, template) values (v_notice, 'account_deleted');
    end if;
    update public.staff_actions set executed_at = now() where id = p_id;
  else
    -- change_parent_email: the notice goes to the OLD address (the one still on file). The change itself is a service step.
    perform public.log_account_event(a.subject, 'email_change_approved', a.reason, array_to_string(a.checks, ','));
    insert into public.staff_mail_queue (to_user, template) values (a.subject, 'email_change_notice');
  end if;
end $$;

-- ---------- appeals ----------
create function public.add_appeal_note(p_subject uuid, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_seat();
  perform public.log_account_event(p_subject, 'appeal_note', public.clean_reason(p_note, 10, 500));
end $$;

create function public.restore_removed(p_subject uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r text;
begin
  perform public.require_seat();
  r := public.clean_reason(p_reason, 10, 300);
  delete from public.account_removals where profile_id = p_subject;
  if not found then
    raise exception 'this account is not waiting for deletion' using errcode = 'P0002';
  end if;
  update public.profiles set status = 'active' where id = p_subject;
  perform public.log_account_event(p_subject, 'restored', r);
  perform public.queue_notice(p_subject, 'account_restored');
end $$;

-- ---------- nightly ----------
create function public.staff_maintenance(p_at timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  x record;
  v_unlocked integer := 0;
  v_purged integer := 0;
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
    perform public.retention_delete_account(x.profile_id);
    v_purged := v_purged + 1;
  end loop;
  return jsonb_build_object('unlocked', v_unlocked, 'purged', v_purged);
end $$;

revoke all on function public.account_search(text, text) from public, anon;
revoke all on function public.account_page(uuid, text) from public, anon;
revoke all on function public.account_lock(uuid, text, date) from public, anon;
revoke all on function public.account_unlock(uuid, text) from public, anon;
revoke all on function public.remove_from_debate(uuid, uuid, text) from public, anon;
revoke all on function public.staff_request(text, uuid, text, text, text[]) from public, anon;
revoke all on function public.staff_pending() from public, anon;
revoke all on function public.staff_cancel(bigint) from public, anon;
revoke all on function public.staff_confirm(bigint) from public, anon;
revoke all on function public.add_appeal_note(uuid, text) from public, anon;
revoke all on function public.restore_removed(uuid, text) from public, anon;
revoke all on function public.staff_maintenance(timestamptz) from public, anon, authenticated;
grant execute on function public.account_search(text, text) to authenticated;
grant execute on function public.account_page(uuid, text) to authenticated;
grant execute on function public.account_lock(uuid, text, date) to authenticated;
grant execute on function public.account_unlock(uuid, text) to authenticated;
grant execute on function public.remove_from_debate(uuid, uuid, text) to authenticated;
grant execute on function public.staff_request(text, uuid, text, text, text[]) to authenticated;
grant execute on function public.staff_pending() to authenticated;
grant execute on function public.staff_cancel(bigint) to authenticated;
grant execute on function public.staff_confirm(bigint) to authenticated;
grant execute on function public.add_appeal_note(uuid, text) to authenticated;
grant execute on function public.restore_removed(uuid, text) to authenticated;
grant execute on function public.staff_maintenance(timestamptz) to service_role;
