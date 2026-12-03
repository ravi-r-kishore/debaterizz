-- T-063: POI requests and the open-floor queue (PRD 3.5). All writes go through functions that check
-- who is asking, who is speaking and the timer. Limits come from settings (CONFIRM in the PRD):
-- poi.min_gap_seconds (default 20) and poi.max_per_debate (default 10). Changes are broadcast on the
-- private channel debate:<id>:poi, readable by the roster and council only; no client can send.

alter table public.poi_queue add column kind text not null default 'poi' check (kind in ('poi', 'floor'));

-- Only the functions below change the queue.
revoke insert, update on public.poi_queue from authenticated;

create function public.poi_setting(p_key text, p_default int) returns int
language sql stable security definer set search_path = '' as $$
  select coalesce((select case when jsonb_typeof(value) = 'number' then (value #>> '{}')::numeric::int end
                   from public.settings where key = p_key), p_default)
$$;

create function public.poi_list_json(p_debate uuid) returns jsonb
language sql volatile security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', q.id, 'kind', q.kind, 'status', q.status, 'at', q.at,
      'from_id', q.from_id, 'from_name', f.display_name,
      'to_id', q.to_id, 'to_name', t.display_name) order by q.at, q.id), '[]'::jsonb)
  from public.poi_queue q
  join public.profiles f on f.id = q.from_id
  left join public.profiles t on t.id = q.to_id
  where q.debate_id = p_debate and q.status in ('waiting', 'offered')
$$;

create function public.poi_row_json(q public.poi_queue) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('id', q.id, 'debate_id', q.debate_id, 'kind', q.kind, 'status', q.status)
$$;

create function public.poi_broadcast(p_debate uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send(jsonb_build_object('debate_id', p_debate, 'queue', public.poi_list_json(p_debate)),
    'poi', 'debate:' || p_debate || ':poi', true);
exception when others then null;
end $$;

create function public.poi_request(p_debate uuid, p_kind text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  d public.debates;
  me public.debate_roles;
  idx int;
  speech_side public.debate_side;
  speaker uuid;
  elapsed bigint;
  prot int;
  dur int;
  q public.poi_queue;
begin
  if uid is null or not public.me_active() or not public.is_rostered(p_debate) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_kind not in ('poi', 'floor') then
    raise exception 'unknown kind' using errcode = '22023';
  end if;
  select * into d from public.debates where id = p_debate for update;
  if not found or d.status <> 'live' then
    raise exception 'this debate is not live' using errcode = 'P0001';
  end if;
  -- Rate limits (per person, per debate).
  if exists (select 1 from public.poi_queue where debate_id = p_debate and from_id = uid and status in ('waiting', 'offered')) then
    raise exception 'you already have a request open' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.poi_queue where debate_id = p_debate and from_id = uid
             and at > clock_timestamp() - make_interval(secs => public.poi_setting('poi.min_gap_seconds', 20))) then
    raise exception 'too soon since your last request' using errcode = 'P0001';
  end if;
  if (select count(*) from public.poi_queue where debate_id = p_debate and from_id = uid)
       >= public.poi_setting('poi.max_per_debate', 10) then
    raise exception 'you have used all your requests for this debate' using errcode = 'P0001';
  end if;

  if p_kind = 'floor' then
    if d.timer_state <> 'finished' then
      raise exception 'the open floor starts after the speeches' using errcode = 'P0001';
    end if;
    insert into public.poi_queue (debate_id, from_id, kind) values (p_debate, uid, 'floor') returning * into q;
  else
    select * into me from public.debate_roles where debate_id = p_debate and user_id = uid and role = 'speaker' limit 1;
    if not found then raise exception 'only speakers can ask for a POI' using errcode = '42501'; end if;
    idx := coalesce(d.timer_speaker_position, 0);
    if d.timer_state <> 'running' or idx > 5 then
      raise exception 'no POIs right now' using errcode = 'P0001';
    end if;
    dur := case d.timer_preset when 'short' then 240000 else 300000 end;
    prot := case d.timer_preset when 'short' then 30000 else 60000 end;
    elapsed := d.timer_elapsed_ms + (extract(epoch from clock_timestamp() - d.timer_started_at) * 1000)::bigint;
    if elapsed < prot or elapsed >= dur - prot then
      raise exception 'no POIs in protected time' using errcode = 'P0001';
    end if;
    speech_side := case when idx % 2 = 0 then 'prop'::public.debate_side else 'opp'::public.debate_side end;
    if me.side is not distinct from speech_side then
      raise exception 'POIs come from the other team' using errcode = 'P0001';
    end if;
    select user_id into speaker from public.debate_roles
      where debate_id = p_debate and role = 'speaker' and side = speech_side and position = idx / 2 + 1 limit 1;
    if speaker is null then raise exception 'nobody is speaking' using errcode = 'P0001'; end if;
    insert into public.poi_queue (debate_id, from_id, to_id, kind) values (p_debate, uid, speaker, 'poi') returning * into q;
  end if;
  perform public.poi_broadcast(p_debate);
  return public.poi_row_json(q);
end $$;

-- accept or decline (the speaker asked; for the open floor, the moderator), offer (moderator, floor),
-- withdraw (the asker).
create function public.poi_respond(p_id uuid, p_action text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  q public.poi_queue;
  is_mod boolean;
  next_status public.poi_status;
begin
  if uid is null or not public.me_active() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_action not in ('accept', 'decline', 'offer', 'withdraw') then
    raise exception 'unknown answer' using errcode = '22023';
  end if;
  select * into q from public.poi_queue where id = p_id for update;
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  is_mod := public.council_can_act() or exists (
    select 1 from public.debate_roles where debate_id = q.debate_id and user_id = uid and role = 'moderator');

  if p_action = 'withdraw' then
    if q.from_id <> uid then raise exception 'not allowed' using errcode = '42501'; end if;
    next_status := 'withdrawn';
  elsif q.kind = 'poi' then
    if p_action = 'offer' or q.to_id is distinct from uid then
      raise exception 'not allowed' using errcode = '42501';
    end if;
    next_status := case p_action when 'accept' then 'accepted' else 'declined' end;
  else
    if not is_mod then raise exception 'not allowed' using errcode = '42501'; end if;
    next_status := case p_action when 'offer' then 'offered' when 'accept' then 'accepted' else 'declined' end;
  end if;

  if q.status not in ('waiting', 'offered') or (p_action = 'offer' and q.status <> 'waiting') then
    raise exception 'that request is already closed' using errcode = 'P0001';
  end if;
  update public.poi_queue set status = next_status where id = p_id returning * into q;
  perform public.poi_broadcast(q.debate_id);
  return public.poi_row_json(q);
end $$;

create function public.poi_list(p_debate uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.me_active() or not (public.is_rostered(p_debate) or public.is_council()) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return public.poi_list_json(p_debate);
end $$;

create function public.poi_topic_ok(p_topic text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare v_debate uuid;
begin
  if p_topic is null or p_topic !~ '^debate:[0-9a-f-]{36}:poi$' then return false; end if;
  begin
    v_debate := split_part(p_topic, ':', 2)::uuid;
  exception when others then return false;
  end;
  if auth.uid() is null or not public.me_active() then return false; end if;
  return public.is_rostered(v_debate) or public.is_council();
end $$;

revoke all on function public.poi_setting(text, int), public.poi_list_json(uuid), public.poi_row_json(public.poi_queue),
  public.poi_broadcast(uuid), public.poi_request(uuid, text), public.poi_respond(uuid, text),
  public.poi_list(uuid), public.poi_topic_ok(text) from public, anon;
grant execute on function public.poi_request(uuid, text), public.poi_respond(uuid, text),
  public.poi_list(uuid), public.poi_topic_ok(text) to authenticated;

do $$
begin
  if to_regclass('realtime.messages') is not null then
    execute $p$create policy poi_listen on realtime.messages for select to authenticated
      using (realtime.messages.extension = 'broadcast' and public.poi_topic_ok(realtime.topic()))$p$;
  end if;
end $$;
