-- T-065: audience poll before and after a debate (PRD 3.5, 7). One vote per phase per person.
-- "before" is open until the speeches start; "after" opens when the timer finishes and needs a
-- "before" vote; the moderator (or acting council) closes voting, and only then does the summary
-- include the shift. Counts under 3 votes stay hidden. Live counts are broadcast in batches: at most
-- one message every poll.batch_seconds (default 5), on the private channel debate:<id>:poll. Clients
-- also refresh the summary on a timer, so a skipped batch is repaired.

alter table public.debates add column poll_closed_at timestamptz;

create table public.debate_poll_batch (
  debate_id uuid primary key references public.debates (id) on delete cascade,
  last_sent timestamptz not null default 'epoch'
);
alter table public.debate_poll_batch enable row level security;
revoke all on public.debate_poll_batch from public, anon, authenticated;

-- Rules for every vote written by a signed-in person, whichever way it arrives.
create function public.polls_before_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare d public.debates;
begin
  if auth.uid() is null then
    return new; -- seed and server writes
  end if;
  select * into d from public.debates where id = new.debate_id;
  if not found or not public.is_rostered(new.debate_id) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if d.poll_closed_at is not null then
    raise exception 'voting is closed' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.polls where debate_id = new.debate_id and phase = new.phase and user_id = new.user_id) then
    raise exception 'you have already voted' using errcode = 'P0001';
  end if;
  if new.phase = 'before' then
    if d.status in ('finished', 'cancelled') or d.timer_state <> 'idle' then
      raise exception 'the first vote is closed' using errcode = 'P0001';
    end if;
  else
    if d.timer_state <> 'finished' and d.status <> 'finished' then
      raise exception 'the second vote opens when the speeches end' using errcode = 'P0001';
    end if;
    if not exists (select 1 from public.polls where debate_id = new.debate_id and phase = 'before' and user_id = new.user_id) then
      raise exception 'vote before the debate to vote after it' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;
create trigger polls_rules before insert on public.polls
  for each row execute function public.polls_before_insert();

create function public.debate_poll_public(p_debate uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  bp bigint; bo bigint; ap bigint; ao bigint; to_opp bigint; to_prop bigint; stayed bigint;
  closed boolean;
begin
  select count(*) filter (where phase = 'before' and vote = 'prop'), count(*) filter (where phase = 'before' and vote = 'opp'),
         count(*) filter (where phase = 'after' and vote = 'prop'), count(*) filter (where phase = 'after' and vote = 'opp')
    into bp, bo, ap, ao from public.polls where debate_id = p_debate;
  select poll_closed_at is not null into closed from public.debates where id = p_debate;
  select count(*) filter (where b.vote = 'prop' and a.vote = 'opp'),
         count(*) filter (where b.vote = 'opp' and a.vote = 'prop'),
         count(*) filter (where b.vote = a.vote)
    into to_opp, to_prop, stayed
    from public.polls b join public.polls a
      on a.debate_id = b.debate_id and a.user_id = b.user_id and a.phase = 'after'
    where b.debate_id = p_debate and b.phase = 'before';
  return jsonb_build_object(
    'debate_id', p_debate,
    'closed', coalesce(closed, false),
    'before', case when bp + bo >= 3 then jsonb_build_object('prop', bp, 'opp', bo) end,
    'after', case when ap + ao >= 3 then jsonb_build_object('prop', ap, 'opp', ao) end,
    'shift', case when coalesce(closed, false) and to_opp + to_prop + stayed >= 3
                  then jsonb_build_object('to_opp', to_opp, 'to_prop', to_prop, 'stayed', stayed) end);
end $$;

-- Sends the public counts, but at most once per batch window unless forced.
create function public.debate_poll_broadcast(p_debate uuid, p_force boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  gap int := coalesce((select case when jsonb_typeof(value) = 'number' then (value #>> '{}')::numeric::int end
                       from public.settings where key = 'poll.batch_seconds'), 5);
  due boolean;
begin
  insert into public.debate_poll_batch (debate_id) values (p_debate) on conflict do nothing;
  update public.debate_poll_batch set last_sent = clock_timestamp()
    where debate_id = p_debate and (p_force or last_sent < clock_timestamp() - make_interval(secs => gap))
    returning true into due;
  if due then
    perform realtime.send(public.debate_poll_public(p_debate), 'poll', 'debate:' || p_debate || ':poll', true);
  end if;
exception when others then null;
end $$;

create function public.polls_after_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.debate_poll_broadcast(new.debate_id, false);
  return null;
end $$;
create trigger polls_announce after insert on public.polls
  for each row execute function public.polls_after_insert();

create function public.debate_poll_cast(p_debate uuid, p_phase public.poll_phase, p_vote public.debate_side) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.me_active() or not public.is_student() or not public.is_rostered(p_debate) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  insert into public.polls (debate_id, phase, user_id, vote) values (p_debate, p_phase, auth.uid(), p_vote);
end $$;

create function public.debate_poll_summary(p_debate uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r jsonb;
begin
  if auth.uid() is null or not public.me_active() or not (public.is_rostered(p_debate) or public.council_can_view()) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  r := public.debate_poll_public(p_debate);
  return r || jsonb_build_object(
    'mine_before', (select vote from public.polls where debate_id = p_debate and phase = 'before' and user_id = auth.uid()),
    'mine_after', (select vote from public.polls where debate_id = p_debate and phase = 'after' and user_id = auth.uid()));
end $$;

create function public.debate_poll_close(p_debate uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare d public.debates;
begin
  if not public.chat_can_moderate(p_debate) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select * into d from public.debates where id = p_debate for update;
  if d.timer_state <> 'finished' and d.status <> 'finished' then
    raise exception 'close voting after the speeches end' using errcode = 'P0001';
  end if;
  update public.debates set poll_closed_at = coalesce(poll_closed_at, now()) where id = p_debate;
  perform public.debate_poll_broadcast(p_debate, true);
end $$;

create function public.poll_topic_ok(p_topic text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare v_debate uuid;
begin
  if p_topic is null or p_topic !~ '^debate:[0-9a-f-]{36}:poll$' then return false; end if;
  begin
    v_debate := split_part(p_topic, ':', 2)::uuid;
  exception when others then return false;
  end;
  return auth.uid() is not null and public.me_active() and (public.is_rostered(v_debate) or public.council_can_view());
end $$;

revoke all on function public.polls_before_insert(), public.polls_after_insert(), public.debate_poll_public(uuid),
  public.debate_poll_broadcast(uuid, boolean), public.debate_poll_cast(uuid, public.poll_phase, public.debate_side),
  public.debate_poll_summary(uuid), public.debate_poll_close(uuid), public.poll_topic_ok(text) from public, anon;
grant execute on function public.debate_poll_cast(uuid, public.poll_phase, public.debate_side),
  public.debate_poll_summary(uuid), public.debate_poll_close(uuid), public.poll_topic_ok(text) to authenticated;

do $$
begin
  if to_regclass('realtime.messages') is not null then
    execute $p$create policy poll_listen on realtime.messages for select to authenticated
      using (realtime.messages.extension = 'broadcast' and public.poll_topic_ok(realtime.topic()))$p$;
  end if;
end $$;

-- Votes are cast only through debate_poll_cast, which carries the timing rules. The trigger above
-- stays as a second wall.
revoke insert on public.polls from authenticated;
