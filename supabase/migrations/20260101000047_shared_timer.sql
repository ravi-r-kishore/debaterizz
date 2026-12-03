-- T-061: the shared timer (PRD 3.1, 3.2). The database holds the state. Only timer_control() changes it
-- and it checks the caller is the debate's moderator (or acting council). Browsers count locally from
-- started_at and the server clock reply. Changes are broadcast on a private channel, debate:<id>:timer,
-- which members may listen to and no client may send on. Same rules as src/lib/wsdc/timer.ts.

alter table public.debates add column timer_preset text not null default 'standard'
  check (timer_preset in ('standard', 'short'));
grant select (timer_preset) on public.debates to authenticated;

-- No direct writes to the timer columns by a signed-in user, not even council.
create function public.debates_timer_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      if new.timer_state <> 'idle' or new.timer_started_at is not null or new.timer_elapsed_ms <> 0
         or new.timer_speaker_position is not null or new.timer_preset <> 'standard' then
        raise exception 'the timer is controlled through timer_control' using errcode = '42501';
      end if;
    elsif new.timer_state is distinct from old.timer_state
       or new.timer_started_at is distinct from old.timer_started_at
       or new.timer_elapsed_ms is distinct from old.timer_elapsed_ms
       or new.timer_speaker_position is distinct from old.timer_speaker_position
       or new.timer_preset is distinct from old.timer_preset then
      raise exception 'the timer is controlled through timer_control' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

create trigger debates_timer_guard before insert or update on public.debates
  for each row execute function public.debates_timer_guard();

create function public.timer_json(d public.debates) returns jsonb
language sql volatile set search_path = '' as $$
  select jsonb_build_object(
    'debate_id', d.id,
    'preset', d.timer_preset,
    'status', d.timer_state,
    'index', coalesce(d.timer_speaker_position, 0),
    'elapsed_ms', d.timer_elapsed_ms,
    'started_at_ms', case when d.timer_started_at is null then null
      else (extract(epoch from d.timer_started_at) * 1000)::bigint end,
    'server_now_ms', (extract(epoch from clock_timestamp()) * 1000)::bigint)
$$;

-- Reconnect: current state plus the server clock. Anyone who can see the debate may read it.
create function public.get_timer(p_debate uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare d public.debates;
begin
  if auth.uid() is null or not public.me_active() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if public.is_mentor() and not public.is_rostered(p_debate) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select * into d from public.debates where id = p_debate;
  if not found then raise exception 'debate not found' using errcode = 'P0002'; end if;
  return public.timer_json(d);
end $$;

create function public.timer_control(p_debate uuid, p_action text, p_preset text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  d public.debates;
  idx int;
  now_ts timestamptz := clock_timestamp();
  out jsonb;
begin
  if uid is null or not public.me_active() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if not (public.council_can_act() or exists (
      select 1 from public.debate_roles where debate_id = p_debate and user_id = uid and role = 'moderator')) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_action not in ('start', 'pause', 'resume', 'next', 'reset', 'set_preset') then
    raise exception 'unknown action' using errcode = '22023';
  end if;
  if p_action = 'set_preset' and p_preset not in ('standard', 'short') then
    raise exception 'unknown preset' using errcode = '22023';
  end if;
  select * into d from public.debates where id = p_debate for update;
  if not found then raise exception 'debate not found' using errcode = 'P0002'; end if;
  if d.status in ('finished', 'cancelled') then
    raise exception 'this debate is over' using errcode = 'P0001';
  end if;
  idx := coalesce(d.timer_speaker_position, 0);

  if d.timer_state <> 'finished' then
    if p_action = 'set_preset' then
      if d.timer_state <> 'idle' or idx <> 0 then
        raise exception 'the preset can only change before the first speech' using errcode = 'P0001';
      end if;
      update public.debates set timer_preset = p_preset where id = p_debate;
    elsif p_action = 'start' and d.timer_state = 'idle' then
      update public.debates set timer_state = 'running', timer_started_at = now_ts, timer_elapsed_ms = 0,
        timer_speaker_position = idx, status = 'live' where id = p_debate;
    elsif p_action = 'pause' and d.timer_state = 'running' then
      update public.debates set timer_state = 'paused', timer_started_at = null,
        timer_elapsed_ms = least(2147483647, d.timer_elapsed_ms
          + (extract(epoch from now_ts - d.timer_started_at) * 1000)::bigint) where id = p_debate;
    elsif p_action = 'resume' and d.timer_state = 'paused' then
      update public.debates set timer_state = 'running', timer_started_at = now_ts where id = p_debate;
    elsif p_action = 'next' then
      update public.debates set timer_speaker_position = idx + 1, timer_started_at = null, timer_elapsed_ms = 0,
        timer_state = case when idx + 1 >= 8 then 'finished'::public.timer_state else 'idle'::public.timer_state end
        where id = p_debate;
    elsif p_action = 'reset' then
      update public.debates set timer_state = 'idle', timer_started_at = null, timer_elapsed_ms = 0
        where id = p_debate;
    end if;
  end if;

  select * into d from public.debates where id = p_debate;
  out := public.timer_json(d);
  insert into public.audit_log (actor, action, target)
    values (uid, 'timer_control', 'debate:' || p_debate || ' ' || p_action);
  -- Tell everyone listening. If realtime is not there (a bare test database) the reply still works.
  begin
    perform realtime.send(out, 'timer', 'debate:' || p_debate || ':timer', true);
  exception when others then null;
  end;
  return out;
end $$;

-- Is this realtime topic a debate timer channel the caller may listen to?
create function public.timer_topic_ok(p_topic text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare v_debate uuid;
begin
  if p_topic is null or p_topic !~ '^debate:[0-9a-f-]{36}:timer$' then return false; end if;
  begin
    v_debate := split_part(p_topic, ':', 2)::uuid;
  exception when others then return false;
  end;
  if auth.uid() is null or not public.me_active() then return false; end if;
  if public.is_mentor() and not public.is_rostered(v_debate) then return false; end if;
  return exists (select 1 from public.debates where id = v_debate);
end $$;

revoke all on function public.timer_control(uuid, text, text), public.get_timer(uuid),
  public.timer_topic_ok(text), public.timer_json(public.debates) from public, anon;
grant execute on function public.timer_control(uuid, text, text), public.get_timer(uuid),
  public.timer_topic_ok(text) to authenticated;

-- Listen only. There is no insert policy, so no client can send on the channel (default deny).
do $$
begin
  if to_regclass('realtime.messages') is not null then
    execute $p$create policy timer_listen on realtime.messages for select to authenticated
      using (realtime.messages.extension = 'broadcast' and public.timer_topic_ok(realtime.topic()))$p$;
  end if;
end $$;
