-- T-044: topic voting for the next debate, and the per-topic Agree/Disagree poll (PRD 5.2, 12.6).
--   * topic_votes: one row per student per approved topic (primary key). Voting is a server function;
--     individual rows stay private (own rows, council). Students see only totals.
--   * topic_polls: a "before" and an "after" Agree(prop)/Disagree(opp) vote per student per topic.
--     No direct writes; "after" needs a "before". Percentages show only once 3 students have voted
--     in that phase, so a small group cannot be read person by person.

create function public.topic_vote_needs_approved() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.motions m where m.id = new.motion_id and m.status = 'approved') then
    raise exception 'that topic is not open for voting' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger topic_votes_approved before insert on public.topic_votes
  for each row execute function public.topic_vote_needs_approved();

create function public.cast_topic_vote(p_motion uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.is_student() or not public.me_active() then
    raise exception 'only students can vote' using errcode = '42501';
  end if;
  if not exists (select 1 from public.motions m where m.id = p_motion and m.status = 'approved') then
    raise exception 'that topic is not open for voting' using errcode = '22023';
  end if;
  insert into public.topic_votes (motion_id, user_id) values (p_motion, auth.uid())
    on conflict (motion_id, user_id) do nothing;
end $$;

create function public.withdraw_topic_vote(p_motion uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  delete from public.topic_votes where motion_id = p_motion and user_id = auth.uid();
end $$;

create function public.topic_vote_counts() returns table (motion_id uuid, votes bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.me_active() then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  return query
    select m.id, count(v.user_id)
      from public.motions m
      left join public.topic_votes v on v.motion_id = m.id
     where m.status = 'approved'
     group by m.id;
end $$;

create table public.topic_polls (
  motion_id uuid not null references public.motions (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  phase public.poll_phase not null,
  vote public.debate_side not null,
  at timestamptz not null default now(),
  primary key (motion_id, user_id, phase)
);
alter table public.topic_polls enable row level security;
create policy topic_polls_read on public.topic_polls for select to authenticated
  using (user_id = auth.uid() or public.is_council());
grant select on public.topic_polls to authenticated;

create function public.cast_topic_poll(p_motion uuid, p_phase public.poll_phase, p_vote public.debate_side) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.is_student() or not public.me_active() then
    raise exception 'only students can vote' using errcode = '42501';
  end if;
  if not exists (select 1 from public.motions m where m.id = p_motion and m.status = 'approved') then
    raise exception 'that topic is not open for voting' using errcode = '22023';
  end if;
  if p_phase = 'after' and not exists (
    select 1 from public.topic_polls t where t.motion_id = p_motion and t.user_id = auth.uid() and t.phase = 'before'
  ) then
    raise exception 'vote before you can vote after' using errcode = '22023';
  end if;
  insert into public.topic_polls (motion_id, user_id, phase, vote) values (p_motion, auth.uid(), p_phase, p_vote);
end $$;

create function public.topic_poll_summary(p_motion uuid)
returns table (before_prop bigint, before_opp bigint, after_prop bigint, after_opp bigint,
               my_before public.debate_side, my_after public.debate_side)
language plpgsql stable security definer set search_path = '' as $$
declare
  bp bigint; bo bigint; ap bigint; ao bigint;
begin
  if auth.uid() is null or not public.me_active() then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  select count(*) filter (where phase = 'before' and vote = 'prop'),
         count(*) filter (where phase = 'before' and vote = 'opp'),
         count(*) filter (where phase = 'after' and vote = 'prop'),
         count(*) filter (where phase = 'after' and vote = 'opp')
    into bp, bo, ap, ao
    from public.topic_polls where motion_id = p_motion;
  return query select
    case when bp + bo >= 3 then bp end, case when bp + bo >= 3 then bo end,
    case when ap + ao >= 3 then ap end, case when ap + ao >= 3 then ao end,
    (select t.vote from public.topic_polls t where t.motion_id = p_motion and t.user_id = auth.uid() and t.phase = 'before'),
    (select t.vote from public.topic_polls t where t.motion_id = p_motion and t.user_id = auth.uid() and t.phase = 'after');
end $$;

revoke all on function public.cast_topic_vote(uuid), public.withdraw_topic_vote(uuid), public.topic_vote_counts(),
  public.cast_topic_poll(uuid, public.poll_phase, public.debate_side), public.topic_poll_summary(uuid) from public, anon;
grant execute on function public.cast_topic_vote(uuid), public.withdraw_topic_vote(uuid), public.topic_vote_counts(),
  public.cast_topic_poll(uuid, public.poll_phase, public.debate_side), public.topic_poll_summary(uuid) to authenticated;
