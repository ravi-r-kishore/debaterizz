-- T-062: the call clock (PRD 3.4). Google Meet ends a free call at 60 minutes. The moderator starts the
-- clock when the call begins; browsers count from the server start time and warn at 50 and 55 minutes.

alter table public.debates add column call_started_at timestamptz;
grant select (call_started_at) on public.debates to authenticated;

create function public.debates_call_clock_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') and new.call_started_at is not null
     and (tg_op = 'INSERT' or new.call_started_at is distinct from old.call_started_at) then
    raise exception 'the call clock is controlled through call_clock' using errcode = '42501';
  end if;
  if current_user in ('authenticated', 'anon') and tg_op = 'UPDATE'
     and old.call_started_at is not null and new.call_started_at is null then
    raise exception 'the call clock is controlled through call_clock' using errcode = '42501';
  end if;
  return new;
end $$;

create trigger debates_call_clock_guard before insert or update on public.debates
  for each row execute function public.debates_call_clock_guard();

create function public.call_clock_json(p_started timestamptz) returns jsonb
language sql volatile set search_path = '' as $$
  select jsonb_build_object(
    'running', p_started is not null,
    'started_at_ms', case when p_started is null then null else (extract(epoch from p_started) * 1000)::bigint end,
    'server_now_ms', (extract(epoch from clock_timestamp()) * 1000)::bigint)
$$;

create function public.get_call_clock(p_debate uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_started timestamptz; v_found boolean;
begin
  if auth.uid() is null or not public.me_active() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if public.is_mentor() and not public.is_rostered(p_debate) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select call_started_at, true into v_started, v_found from public.debates where id = p_debate;
  if not coalesce(v_found, false) then raise exception 'debate not found' using errcode = 'P0002'; end if;
  return public.call_clock_json(v_started);
end $$;

create function public.call_clock(p_debate uuid, p_action text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  d public.debates;
begin
  if uid is null or not public.me_active() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if not (public.council_can_act() or exists (
      select 1 from public.debate_roles where debate_id = p_debate and user_id = uid and role = 'moderator')) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_action not in ('start', 'clear') then
    raise exception 'unknown action' using errcode = '22023';
  end if;
  select * into d from public.debates where id = p_debate for update;
  if not found then raise exception 'debate not found' using errcode = 'P0002'; end if;
  if d.status in ('finished', 'cancelled') then
    raise exception 'this debate is over' using errcode = 'P0001';
  end if;
  if p_action = 'start' and d.call_started_at is null then
    update public.debates set call_started_at = clock_timestamp() where id = p_debate returning * into d;
  elsif p_action = 'clear' then
    update public.debates set call_started_at = null where id = p_debate returning * into d;
  end if;
  insert into public.audit_log (actor, action, target)
    values (uid, 'call_clock', 'debate:' || p_debate || ' ' || p_action);
  return public.call_clock_json(d.call_started_at);
end $$;

revoke all on function public.call_clock(uuid, text), public.get_call_clock(uuid),
  public.call_clock_json(timestamptz) from public, anon;
grant execute on function public.call_clock(uuid, text), public.get_call_clock(uuid) to authenticated;
