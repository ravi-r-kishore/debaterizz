-- T-026d: using a recovery code (OPERATOR-CONSOLE O-04). Service role only.
-- A code NEVER signs anyone in and never gives aal2. It only lets the person, already signed in with
-- their password, drop the old authenticator factor (done by the Edge Function) and enrol a new one.
create table public.staff_recovery_failures (
  profile_id uuid not null references public.profiles (id) on delete cascade,
  failed_at timestamptz not null default now()
);
create index staff_recovery_failures_idx on public.staff_recovery_failures (profile_id, failed_at);
alter table public.staff_recovery_failures enable row level security;
revoke all on public.staff_recovery_failures from public, anon, authenticated;

create function public.consume_recovery_code(p_profile uuid, p_hash text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  hit int;
begin
  if (select count(*) from public.staff_recovery_failures
        where profile_id = p_profile and failed_at > now() - interval '1 hour') >= 5 then
    return 'locked';
  end if;
  update public.staff_recovery_codes set used_at = now()
    where profile_id = p_profile and code_hash = p_hash and used_at is null
      and exists (select 1 from public.staff_seats where profile_id = p_profile);
  get diagnostics hit = row_count;
  if hit = 0 then
    if exists (select 1 from public.profiles where id = p_profile) then
      insert into public.staff_recovery_failures (profile_id) values (p_profile);
      perform public.audit_parent_action(p_profile, 'admin_recovery_code_failed', 'profiles:' || p_profile::text);
    end if;
    -- Returned, not raised: a raise would roll back the failure record and the lockout would never count.
    return 'wrong';
  end if;
  perform public.audit_parent_action(p_profile, 'admin_recovery_code_used', 'profiles:' || p_profile::text);
  return 'ok';
end $$;
revoke all on function public.consume_recovery_code(uuid, text) from public, anon, authenticated;
grant execute on function public.consume_recovery_code(uuid, text) to service_role;
