-- T-092: retention jobs (PRD 7, retention is CONFIRM so every number is a setting).
--  retention.chat_days       default 90   chat messages older than this are deleted
--  retention.inactive_months default 12   students and mentors idle this long are warned, then deleted
--  retention.warning_days    default 30   days between the warning and the deletion
-- retention_run(p_at) takes the clock as a parameter so tests can mock the date. Service role only.
-- Council, operator, deputy and parent accounts are never deleted by this job (a parent leaves through the
-- parent dashboard; staff accounts are handled by the Operator). Coming back (any sign-in) cancels a warning.
-- The warning mail goes to the parent for a child (children have no email) and is queued here; sending is H-5.

alter table public.profiles add column last_active_at timestamptz not null default now();

create function public.touch_active() returns void
language sql security definer set search_path = '' as $$
  update public.profiles set last_active_at = now()
  where id = auth.uid() and last_active_at < now() - interval '1 hour'
$$;
revoke all on function public.touch_active() from public, anon;
grant execute on function public.touch_active() to authenticated;

create table public.retention_warnings (
  id bigint generated always as identity primary key,
  user_id uuid not null unique references public.profiles (id) on delete cascade,
  warned_at timestamptz not null,
  delete_on timestamptz not null,
  mailed_at timestamptz
);
alter table public.retention_warnings enable row level security;
revoke all on public.retention_warnings from public, anon, authenticated;

create function public.retention_setting(p_name text) returns integer
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select case when jsonb_typeof(s.value) = 'number' then (s.value #>> '{}')::int end
       from public.settings s where s.key = 'retention.' || p_name),
    case p_name when 'chat_days' then 90 when 'inactive_months' then 12 when 'warning_days' then 30 end)
$$;
revoke all on function public.retention_setting(text) from public, anon, authenticated;
grant execute on function public.retention_setting(text) to service_role;

-- Same clean-up as parent_delete_child (T-090): drafts go, approved public content stays without an author link.
create function public.retention_delete_account(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.invites set used_by = null where used_by = p_user;
  delete from public.review_items
    where author_id = p_user or (item_type = 'dossier' and item_id in
      (select id from public.dossiers where author_id = p_user and status <> 'approved'));
  delete from public.dossiers where author_id = p_user and status <> 'approved';
  delete from public.blog_posts where author_id = p_user and status <> 'approved';
  delete from public.motions where submitted_by = p_user and status <> 'approved';
  if to_regclass('storage.objects') is not null then
    insert into public.storage_cleanup (bucket, path)
      select o.bucket_id, o.name from storage.objects o
      where o.bucket_id = 'profile-photos' and o.name like p_user::text || '/%';
  end if;
  delete from auth.users where id = p_user;
end $$;
revoke all on function public.retention_delete_account(uuid) from public, anon, authenticated;

create function public.retention_run(p_at timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  v_chat int;
  v_cleared int;
  v_warned int := 0;
  v_deleted int := 0;
  idle interval := make_interval(months => public.retention_setting('inactive_months'));
  grace interval := make_interval(days => public.retention_setting('warning_days'));
begin
  if coalesce(auth.role(), current_user) not in ('service_role', 'postgres', 'supabase_admin') then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  delete from public.chat_messages where at < p_at - make_interval(days => public.retention_setting('chat_days'));
  get diagnostics v_chat = row_count;

  -- anyone active since the warning is let off
  delete from public.retention_warnings w using public.profiles p
    where p.id = w.user_id and p.last_active_at > w.warned_at;
  get diagnostics v_cleared = row_count;

  -- delete after the grace period, only if still idle
  for r in
    select w.user_id from public.retention_warnings w join public.profiles p on p.id = w.user_id
    where w.delete_on <= p_at and p.last_active_at < p_at - idle and p.role in ('student', 'mentor')
  loop
    perform public.audit_parent_action(null, 'retention_delete', 'profiles:' || r.user_id::text);
    perform public.retention_delete_account(r.user_id);
    v_deleted := v_deleted + 1;
  end loop;

  -- warn when deletion would be due within the grace period
  for r in
    select p.id from public.profiles p
    where p.role in ('student', 'mentor') and p.last_active_at < p_at - (idle - grace)
      and not exists (select 1 from public.retention_warnings w where w.user_id = p.id)
  loop
    insert into public.retention_warnings (user_id, warned_at, delete_on) values (r.id, p_at, p_at + grace);
    perform public.audit_parent_action(null, 'retention_warn', 'profiles:' || r.id::text);
    v_warned := v_warned + 1;
  end loop;

  return jsonb_build_object('chat_deleted', v_chat, 'warnings_cleared', v_cleared,
                            'warned', v_warned, 'deleted', v_deleted);
end $$;
revoke all on function public.retention_run(timestamptz) from public, anon, authenticated;
grant execute on function public.retention_run(timestamptz) to service_role;

-- Mail list: to the parent (live consent link) for a child, to the person for a mentor. No names, only the date.
create function public.retention_mail_pending()
returns table (warning_id bigint, to_user uuid, delete_on timestamptz)
language sql stable security definer set search_path = '' as $$
  select w.id,
         case when p.role = 'student' then (select f.parent_id from public.families f where f.child_id = p.id
                                             order by f.consented_at nulls last limit 1)
              else p.id end,
         w.delete_on
  from public.retention_warnings w join public.profiles p on p.id = w.user_id
  where w.mailed_at is null
$$;
create function public.retention_mail_done(p_ids bigint[]) returns void
language sql security definer set search_path = '' as $$
  update public.retention_warnings set mailed_at = now() where id = any (p_ids)
$$;
revoke all on function public.retention_mail_pending(), public.retention_mail_done(bigint[]) from public, anon, authenticated;
grant execute on function public.retention_mail_pending(), public.retention_mail_done(bigint[]) to service_role;
