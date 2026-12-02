-- T-050: council schedules a debate (PRD 3.2, 3.4). These functions check who is asking and what
-- they send. Times are stored as UTC instants; the app
-- shows them in IST (Asia/Kolkata).

alter table public.debates add column judges_needed smallint not null default 3
  check (judges_needed between 1 and 5);
update public.debates set preset = 'standard' where preset = 'wsdc';
alter table public.debates alter column preset set default 'standard';
alter table public.debates add constraint debates_preset_check check (preset in ('standard', 'short'));

-- Note: council's older direct insert and update grants on debates are left as they were, because
-- rls.test.sql relies on them (see PROGRESS, T-050). The functions below are the checked path.
grant select (judges_needed) on public.debates to authenticated;

create function public.debate_check_inputs(p_motion uuid, p_preset text, p_starts timestamptz, p_judges int) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_preset is null or p_preset not in ('standard', 'short') then
    raise exception 'preset must be standard or short' using errcode = '22023';
  end if;
  if p_starts is null or p_starts <= now() or p_starts > now() + interval '1 year' then
    raise exception 'the start time must be in the future and within a year' using errcode = '22023';
  end if;
  if p_judges is null or p_judges < 1 or p_judges > 5 then
    raise exception 'judges must be 1 to 5' using errcode = '22023';
  end if;
  if not exists (select 1 from public.motions where id = p_motion and status = 'approved') then
    raise exception 'the motion must be an approved topic' using errcode = 'P0001';
  end if;
end $$;

create function public.schedule_debate(p_motion uuid, p_preset text, p_starts_at timestamptz, p_judges int) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); v_id uuid;
begin
  if uid is null or not public.council_can_act() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  perform public.debate_check_inputs(p_motion, p_preset, p_starts_at, p_judges);
  insert into public.debates (motion_id, preset, starts_at, judges_needed, status)
    values (p_motion, p_preset, p_starts_at, p_judges, 'scheduled') returning id into v_id;
  insert into public.audit_log (actor, action, target) values (uid, 'debate_schedule', 'debate:' || v_id);
  return v_id;
end $$;

create function public.edit_debate(p_id uuid, p_motion uuid, p_preset text, p_starts_at timestamptz, p_judges int) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); v_status public.debate_status;
begin
  if uid is null or not public.council_can_act() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select status into v_status from public.debates where id = p_id for update;
  if v_status is null then raise exception 'debate not found' using errcode = 'P0002'; end if;
  if v_status not in ('scheduled', 'open') then
    raise exception 'this debate can no longer be edited' using errcode = 'P0001';
  end if;
  perform public.debate_check_inputs(p_motion, p_preset, p_starts_at, p_judges);
  update public.debates set motion_id = p_motion, preset = p_preset, starts_at = p_starts_at, judges_needed = p_judges
    where id = p_id;
  insert into public.audit_log (actor, action, target) values (uid, 'debate_edit', 'debate:' || p_id);
end $$;

create function public.cancel_debate(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); v_status public.debate_status;
begin
  if uid is null or not public.council_can_act() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select status into v_status from public.debates where id = p_id for update;
  if v_status is null then raise exception 'debate not found' using errcode = 'P0002'; end if;
  if v_status not in ('scheduled', 'open') then
    raise exception 'this debate can no longer be cancelled' using errcode = 'P0001';
  end if;
  update public.debates set status = 'cancelled' where id = p_id;
  insert into public.audit_log (actor, action, target) values (uid, 'debate_cancel', 'debate:' || p_id);
end $$;

revoke all on function public.debate_check_inputs(uuid, text, timestamptz, int) from public, anon, authenticated;
revoke all on function public.schedule_debate(uuid, text, timestamptz, int) from public, anon;
revoke all on function public.edit_debate(uuid, uuid, text, timestamptz, int) from public, anon;
revoke all on function public.cancel_debate(uuid) from public, anon;
grant execute on function public.schedule_debate(uuid, text, timestamptz, int),
  public.edit_debate(uuid, uuid, text, timestamptz, int), public.cancel_debate(uuid) to authenticated;
