-- T-093a: Operator Today screen data (OPERATOR-CONSOLE O-10, O-11, O-20 to O-23, O-100, O-101).
--  operator_today()           card counts with oldest ages, health numbers, away dates
--  operator_set_away(date)    "away until"; the other seat holder gets a notice
--  record_heartbeat(kind)     backup and keep-alive jobs (service role only)
--  record_admin_access / admin_access_list   the break-glass form (append-only)
--  key_rotation_list / mark_key_rotated      the key rotation checklist
--  weekly_operator_summary()  counts only, for the Monday email (sending waits on H-5)
-- Every client function needs a seat holder with the authenticator app (require_seat). Counts only; no names or text.
-- Not tracked yet (returned as null so the screen says so): data requests (T-093c), realtime messages and builds.

alter table public.staff_seats add column away_until date;

alter table public.staff_notices drop constraint staff_notices_kind_check;
alter table public.staff_notices add constraint staff_notices_kind_check
  check (kind in ('overdue_review', 'escalated_review', 'escalated_report', 'stale_hide', 'operator_away'));

create table public.system_heartbeats (
  kind text primary key check (kind in ('backup', 'keepalive')),
  at timestamptz not null default now()
);
alter table public.system_heartbeats enable row level security;
revoke all on public.system_heartbeats from public, anon, authenticated;

create function public.record_heartbeat(p_kind text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'only the scheduled job can do this' using errcode = '42501';
  end if;
  if p_kind not in ('backup', 'keepalive') then
    raise exception 'unknown heartbeat' using errcode = '22023';
  end if;
  insert into public.system_heartbeats (kind, at) values (p_kind, now())
    on conflict (kind) do update set at = excluded.at;
end $$;

create table public.breakglass_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor uuid references public.profiles (id) on delete set null,
  used_on date not null,
  service text not null check (char_length(service) between 1 and 80),
  reason text not null check (char_length(reason) between 10 and 500),
  changed text check (char_length(changed) <= 500)
);
alter table public.breakglass_log enable row level security;
revoke all on public.breakglass_log from public, anon, authenticated;
create function public.admin_access_log_append_only() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'the admin access log cannot be changed' using errcode = '42501';
end $$;
create trigger admin_access_log_no_edit before update or delete on public.breakglass_log
  for each row execute function public.admin_access_log_append_only();

create function public.record_admin_access(p_used_on date, p_service text, p_reason text, p_changed text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_seat();
  if p_used_on is null or p_used_on > current_date or char_length(coalesce(trim(p_service), '')) = 0
     or char_length(coalesce(trim(p_reason), '')) < 10 or char_length(p_reason) > 500
     or char_length(coalesce(p_changed, '')) > 500 then
    raise exception 'give the date, the service and a reason of 10 to 500 characters' using errcode = 'P0001';
  end if;
  insert into public.breakglass_log (actor, used_on, service, reason, changed)
    values (auth.uid(), p_used_on, trim(p_service), trim(p_reason), nullif(trim(coalesce(p_changed, '')), ''));
  insert into public.audit_log (actor, action, target) values (auth.uid(), 'admin_access_recorded', null);
end $$;

create function public.admin_access_list()
returns table (id bigint, at timestamptz, used_on date, service text, reason text, changed text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_seat();
  return query select a.id, a.at, a.used_on, a.service, a.reason, a.changed
    from public.breakglass_log a order by a.used_on desc, a.id desc limit 200;
end $$;

create table public.key_rotations (
  service text primary key,
  label text not null,
  how_to text not null,
  last_rotated date,
  sort integer not null
);
alter table public.key_rotations enable row level security;
revoke all on public.key_rotations from public, anon, authenticated;
insert into public.key_rotations (service, label, how_to, sort) values
  ('supabase_service_key', 'Supabase service key', 'Supabase dashboard, Project settings, API keys: create a new secret key, update the Edge Function secrets and the backup job, then delete the old key.', 1),
  ('supabase_database_password', 'Supabase database password', 'Project settings, Database: reset the password, update the backup job, and record the use in the admin access log.', 2),
  ('email_app_password', 'Email sender app password', 'Revoke the Gmail app password, create a new one, and enter it in Supabase Authentication, SMTP settings.', 3),
  ('job_secrets', 'Scheduled job secrets', 'Generate a new random secret for each Edge Function job, set it in the function secrets and in the scheduler.', 4),
  ('hosting_account', 'Hosting and repository accounts', 'Change the password, check the two-step login device list, and remove anyone who has left.', 5);

create function public.key_rotation_list()
returns table (service text, label text, how_to text, last_rotated date)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_seat();
  return query select k.service, k.label, k.how_to, k.last_rotated from public.key_rotations k order by k.sort;
end $$;

create function public.mark_key_rotated(p_service text, p_on date) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_seat();
  if p_on is null or p_on > current_date then
    raise exception 'pick today or an earlier date' using errcode = '22023';
  end if;
  update public.key_rotations set last_rotated = p_on where service = p_service;
  if not found then
    raise exception 'unknown service' using errcode = 'P0002';
  end if;
  insert into public.audit_log (actor, action, target) values (auth.uid(), 'key_rotated', p_service);
end $$;

create function public.operator_set_away(p_until date) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
begin
  perform public.require_seat();
  if p_until is not null and (p_until < current_date or p_until > current_date + 120) then
    raise exception 'pick a date from today to 120 days ahead' using errcode = '22023';
  end if;
  update public.staff_seats set away_until = p_until where profile_id = uid;
  if p_until is not null then
    insert into public.staff_notices (to_profile, kind, ref, body)
    select s.profile_id, 'operator_away', uid::text || ':' || p_until::text,
           'The other adult is away until ' || p_until::text || '. Urgent items come to you first.'
    from public.staff_seats s where s.profile_id <> uid
    on conflict (to_profile, kind, ref) do nothing;
  end if;
end $$;

create function public.operator_today() returns jsonb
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
    'data_requests', null,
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

-- Counts only. The scheduled job or a seat holder may call it; the email waits on H-5.
create function public.weekly_operator_summary(p_now timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    perform public.require_seat();
  end if;
  return jsonb_build_object(
    'today', jsonb_build_object(
      'pending_families', (select count(*)::int from public.profiles where role = 'parent' and status = 'pending'),
      'escalations', (select count(*)::int from public.review_items where state = 'pending_review' and escalated_at is not null),
      'hidden', (select count(*)::int from public.report_actions where action in ('hide', 'mute') and reviewed_at is null),
      'mentor_applications', (select count(*)::int from public.mentor_applications where decision is null),
      'reports_over_48h', (select count(*)::int from public.reports where status = 'open' and created_at < p_now - interval '48 hours')),
    'council', public.weekly_council_summary(p_now));
end $$;

revoke all on function public.record_heartbeat(text) from public, anon, authenticated;
revoke all on function public.record_admin_access(date, text, text, text) from public, anon;
revoke all on function public.admin_access_list() from public, anon;
revoke all on function public.key_rotation_list() from public, anon;
revoke all on function public.mark_key_rotated(text, date) from public, anon;
revoke all on function public.operator_set_away(date) from public, anon;
revoke all on function public.operator_today() from public, anon;
revoke all on function public.weekly_operator_summary(timestamptz) from public, anon;
grant execute on function public.record_heartbeat(text) to service_role;
grant execute on function public.record_admin_access(date, text, text, text) to authenticated;
grant execute on function public.admin_access_list() to authenticated;
grant execute on function public.key_rotation_list() to authenticated;
grant execute on function public.mark_key_rotated(text, date) to authenticated;
grant execute on function public.operator_set_away(date) to authenticated;
grant execute on function public.operator_today() to authenticated;
grant execute on function public.weekly_operator_summary(timestamptz) to authenticated, service_role;
