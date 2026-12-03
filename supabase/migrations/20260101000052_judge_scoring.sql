-- T-070: judge scoring (PRD 3.6). A judge rates each speaker 1 to 5 on style, content and strategy;
-- the points stored are the WSDC weighting: style 40, content 40, strategy 20 (rating x 8, x 8, x 4).
-- Written feedback is required. Each judge also picks the winning side. Several judges are averaged
-- for the council only. Speakers and parents see their own scores only after the result is published
-- (the existing scores_read policy); no one else ever sees a judge's scores except that judge.
-- Scores are written only through these functions (the rules cannot be skipped by a direct insert).
-- The scale is a CONFIRM item in the PRD; the mapping lives in one place (judge_points below).

alter table public.scores
  add column style_rating smallint check (style_rating between 1 and 5),
  add column content_rating smallint check (content_rating between 1 and 5),
  add column strategy_rating smallint check (strategy_rating between 1 and 5),
  add column updated_at timestamptz not null default now();

create table public.judge_picks (
  debate_id uuid not null references public.debates (id) on delete cascade,
  judge_id uuid not null references public.profiles (id) on delete cascade,
  winner_side public.debate_side not null,
  at timestamptz not null default now(),
  primary key (debate_id, judge_id)
);
alter table public.judge_picks enable row level security;
revoke all on public.judge_picks from public, anon, authenticated;
create policy judge_picks_read on public.judge_picks for select to authenticated
  using (judge_id = auth.uid() or public.is_council());
grant select on public.judge_picks to authenticated;

-- Direct writes are closed; the functions below carry the rules.
revoke insert, update on public.scores from authenticated;

create function public.is_debate_judge(p_debate uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and public.me_active() and exists (
    select 1 from public.debate_roles
    where debate_id = p_debate and user_id = auth.uid() and role = 'judge')
$$;

create function public.result_is_published(p_debate uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.results where debate_id = p_debate and published_at is not null and published_at <= now())
$$;

create function public.judge_submit_score(
  p_debate uuid, p_speaker uuid, p_style int, p_content int, p_strategy int, p_feedback text
) returns void
language plpgsql security definer set search_path = '' as $$
declare d public.debates; fb text := btrim(coalesce(p_feedback, ''));
begin
  if not public.is_debate_judge(p_debate) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select * into d from public.debates where id = p_debate;
  if d.status not in ('live', 'finished') then
    raise exception 'scoring opens when the debate starts' using errcode = 'P0001';
  end if;
  if public.result_is_published(p_debate) then
    raise exception 'the result is published, so scores are locked' using errcode = 'P0001';
  end if;
  if p_style is null or p_content is null or p_strategy is null
     or p_style not between 1 and 5 or p_content not between 1 and 5 or p_strategy not between 1 and 5 then
    raise exception 'each rating is 1 to 5' using errcode = 'P0001';
  end if;
  if fb = '' then
    raise exception 'written feedback is required' using errcode = 'P0001';
  end if;
  if char_length(fb) > 2000 then
    raise exception 'feedback is limited to 2000 characters' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.debate_roles where debate_id = p_debate and user_id = p_speaker and role = 'speaker') then
    raise exception 'only speakers are scored' using errcode = 'P0001';
  end if;
  insert into public.scores (debate_id, judge_id, speaker_id, style, content, strategy,
      style_rating, content_rating, strategy_rating, feedback)
    values (p_debate, auth.uid(), p_speaker, p_style * 8, p_content * 8, p_strategy * 4,
      p_style, p_content, p_strategy, fb)
    on conflict (debate_id, judge_id, speaker_id) do update set
      style = excluded.style, content = excluded.content, strategy = excluded.strategy,
      style_rating = excluded.style_rating, content_rating = excluded.content_rating,
      strategy_rating = excluded.strategy_rating, feedback = excluded.feedback, updated_at = now();
end $$;

create function public.judge_pick_winner(p_debate uuid, p_side public.debate_side) returns void
language plpgsql security definer set search_path = '' as $$
declare d public.debates;
begin
  if not public.is_debate_judge(p_debate) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_side is null then
    raise exception 'pick a winning side' using errcode = 'P0001';
  end if;
  select * into d from public.debates where id = p_debate;
  if d.status not in ('live', 'finished') then
    raise exception 'picking opens when the debate starts' using errcode = 'P0001';
  end if;
  if public.result_is_published(p_debate) then
    raise exception 'the result is published, so picks are locked' using errcode = 'P0001';
  end if;
  insert into public.judge_picks (debate_id, judge_id, winner_side) values (p_debate, auth.uid(), p_side)
    on conflict (debate_id, judge_id) do update set winner_side = excluded.winner_side, at = now();
end $$;

-- A judge's own ballot: their scores and their pick.
create function public.judge_my_ballot(p_debate uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_debate_judge(p_debate) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'locked', public.result_is_published(p_debate),
    'winner', (select winner_side from public.judge_picks where debate_id = p_debate and judge_id = auth.uid()),
    'scores', coalesce((select jsonb_agg(jsonb_build_object(
        'speaker_id', s.speaker_id, 'style', s.style_rating, 'content', s.content_rating,
        'strategy', s.strategy_rating, 'feedback', s.feedback) order by s.speaker_id)
      from public.scores s where s.debate_id = p_debate and s.judge_id = auth.uid()), '[]'::jsonb));
end $$;

-- Averages across judges, for the council only (never for speakers, whatever the state).
create function public.debate_score_summary(p_debate uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare prop_n int; opp_n int; judges_n int;
begin
  if auth.uid() is null or not public.council_can_view() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select count(*) filter (where winner_side = 'prop'), count(*) filter (where winner_side = 'opp'), count(*)
    into prop_n, opp_n, judges_n from public.judge_picks where debate_id = p_debate;
  return jsonb_build_object(
    'judges_picked', judges_n,
    'prop_picks', prop_n,
    'opp_picks', opp_n,
    'winner', case when prop_n > opp_n then 'prop' when opp_n > prop_n then 'opp' end,
    'speakers', coalesce((
      select jsonb_agg(jsonb_build_object(
        'speaker_id', r.user_id, 'side', r.side, 'position', r.position,
        'judges', (select count(*) from public.scores s where s.debate_id = p_debate and s.speaker_id = r.user_id),
        'style', (select round(avg(s.style), 1) from public.scores s where s.debate_id = p_debate and s.speaker_id = r.user_id),
        'content', (select round(avg(s.content), 1) from public.scores s where s.debate_id = p_debate and s.speaker_id = r.user_id),
        'strategy', (select round(avg(s.strategy), 1) from public.scores s where s.debate_id = p_debate and s.speaker_id = r.user_id),
        'total', (select round(avg(s.style + s.content + s.strategy), 1) from public.scores s where s.debate_id = p_debate and s.speaker_id = r.user_id))
        order by r.side, r.position)
      from public.debate_roles r where r.debate_id = p_debate and r.role = 'speaker'), '[]'::jsonb));
end $$;

revoke all on function public.is_debate_judge(uuid), public.result_is_published(uuid),
  public.judge_submit_score(uuid, uuid, int, int, int, text), public.judge_pick_winner(uuid, public.debate_side),
  public.judge_my_ballot(uuid), public.debate_score_summary(uuid) from public, anon;
grant execute on function public.is_debate_judge(uuid), public.result_is_published(uuid),
  public.judge_submit_score(uuid, uuid, int, int, int, text), public.judge_pick_winner(uuid, public.debate_side),
  public.judge_my_ballot(uuid), public.debate_score_summary(uuid) to authenticated;
