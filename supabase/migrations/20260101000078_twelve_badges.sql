-- Redesign feedback 2026-12-17 (Ravi decided): the 12 badges. None of them needs a win.
-- Names and "how you earn it" text match src/features/engagement/badgeCatalog.ts.
-- * weekly-champion (judges' winning team) is retired; audience-favourite is renamed Crowd Pick.
-- * Debate badges are awarded when a result is published (award_debate_badges, called by the
--   existing results_after_publish trigger). Reply Ready and Mentor's Nod come from a judge's marks
--   on the ballot (new table speech_marks, written only through judge_mark_speech).
-- * Dossier, motion, rating and streak badges are awarded by triggers on those tables.
-- * Students only (the badge helper checks the role). Existing data is back-filled once at the end.

delete from public.badges where id = 'weekly-champion';
update public.badges set name = 'Crowd Pick',
  description = 'The audience rates you the top speaker in a debate.' where id = 'audience-favourite';
insert into public.badges (id, name, description) values
  ('first-mic', 'First Mic', 'Speak in your first debate.'),
  ('full-bench', 'Full Bench', 'Speak as 1st, 2nd and 3rd speaker (across any debates).'),
  ('reply-ready', 'Reply Ready', 'Give a reply speech. A judge marks it on the ballot.'),
  ('streak-starter', 'Streak Starter', 'Keep a 1-week streak.'),
  ('iron-streak', 'Iron Streak', 'Keep a 4-week streak.'),
  ('researcher', 'Researcher', 'Get 1 dossier approved.'),
  ('archivist', 'Archivist', 'Get 5 dossiers approved.'),
  ('motion-maker', 'Motion Maker', 'Get a motion you proposed approved.'),
  ('fair-critic', 'Fair Critic', 'Rate 5 speakers as audience, using the star form.'),
  ('both-sides', 'Both Sides', 'Speak for Proposition in one debate and Opposition in another.'),
  ('mentors-nod', 'Mentor''s Nod', 'A judge marks your speech as a standout.')
on conflict (id) do update set name = excluded.name, description = excluded.description;

-- One place that hands out a badge: students only, once each.
create function public.give_badge(p_user uuid, p_badge text) returns void
language sql security definer set search_path = '' as $$
  insert into public.user_badges (user_id, badge_id)
    select p_user, p_badge from public.profiles where id = p_user and role = 'student'
    on conflict do nothing
$$;

-- Judge's marks per speaker: "gave the reply speech" and "standout speech".
create table public.speech_marks (
  debate_id uuid not null references public.debates (id) on delete cascade,
  judge_id uuid not null references public.profiles (id) on delete cascade,
  speaker_id uuid not null references public.profiles (id) on delete cascade,
  gave_reply boolean not null default false,
  standout boolean not null default false,
  at timestamptz not null default now(),
  primary key (debate_id, judge_id, speaker_id)
);
alter table public.speech_marks enable row level security;
revoke all on public.speech_marks from public, anon, authenticated;
create policy speech_marks_read on public.speech_marks for select to authenticated
  using (judge_id = auth.uid() or public.is_council());
grant select on public.speech_marks to authenticated;

create function public.judge_mark_speech(p_debate uuid, p_speaker uuid, p_gave_reply boolean, p_standout boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare d public.debates;
begin
  if not public.is_debate_judge(p_debate) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select * into d from public.debates where id = p_debate;
  if d.status not in ('live', 'finished') then
    raise exception 'marks open when the debate starts' using errcode = 'P0001';
  end if;
  if public.result_is_published(p_debate) then
    raise exception 'the result is published, so marks are locked' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.debate_roles where debate_id = p_debate and user_id = p_speaker and role = 'speaker') then
    raise exception 'only speakers are marked' using errcode = 'P0001';
  end if;
  insert into public.speech_marks (debate_id, judge_id, speaker_id, gave_reply, standout)
    values (p_debate, auth.uid(), p_speaker, coalesce(p_gave_reply, false), coalesce(p_standout, false))
    on conflict (debate_id, judge_id, speaker_id) do update set
      gave_reply = excluded.gave_reply, standout = excluded.standout, at = now();
end $$;

-- The judge's ballot now also returns their marks.
create or replace function public.judge_my_ballot(p_debate uuid) returns jsonb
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
      from public.scores s where s.debate_id = p_debate and s.judge_id = auth.uid()), '[]'::jsonb),
    'marks', coalesce((select jsonb_agg(jsonb_build_object(
        'speaker_id', m.speaker_id, 'gave_reply', m.gave_reply, 'standout', m.standout) order by m.speaker_id)
      from public.speech_marks m where m.debate_id = p_debate and m.judge_id = auth.uid()), '[]'::jsonb));
end $$;

-- Badges for one published debate. Safe to run twice.
create or replace function public.award_debate_badges(p_debate uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare r record; v_fav uuid; v_top numeric; v_ties int;
begin
  for r in select user_id from public.debate_roles where debate_id = p_debate and role = 'speaker' loop
    perform public.give_badge(r.user_id, 'first-mic');
    -- Full Bench: positions 1, 2 and 3 across all published debates.
    if (select count(distinct dr.position) from public.debate_roles dr
          join public.results res on res.debate_id = dr.debate_id and res.published_at is not null
          where dr.user_id = r.user_id and dr.role = 'speaker' and dr.position between 1 and 3) = 3 then
      perform public.give_badge(r.user_id, 'full-bench');
    end if;
    -- Both Sides: spoke for Proposition and for Opposition in published debates.
    if (select count(distinct dr.side) from public.debate_roles dr
          join public.results res on res.debate_id = dr.debate_id and res.published_at is not null
          where dr.user_id = r.user_id and dr.role = 'speaker' and dr.side is not null) = 2 then
      perform public.give_badge(r.user_id, 'both-sides');
    end if;
  end loop;

  -- Reply Ready and Mentor's Nod: any judge's mark on this debate.
  for r in select distinct speaker_id from public.speech_marks where debate_id = p_debate and gave_reply loop
    perform public.give_badge(r.speaker_id, 'reply-ready');
  end loop;
  for r in select distinct speaker_id from public.speech_marks where debate_id = p_debate and standout loop
    perform public.give_badge(r.speaker_id, 'mentors-nod');
  end loop;

  -- Crowd Pick (id audience-favourite): highest average audience rating, at least 3 raters, no tie.
  create temporary table if not exists pg_temp.fav (speaker_id uuid, avg_r numeric) on commit drop;
  delete from pg_temp.fav;
  insert into pg_temp.fav
    select speaker_id, avg((arguments + delivery + persuasiveness) / 3.0)
    from public.ratings
    where debate_id = p_debate and arguments is not null
    group by speaker_id having count(*) >= 3;
  select max(avg_r) into v_top from pg_temp.fav;
  select count(*) into v_ties from pg_temp.fav where avg_r = v_top;
  if v_top is not null and v_ties = 1 then
    select speaker_id into v_fav from pg_temp.fav where avg_r = v_top;
    perform public.give_badge(v_fav, 'audience-favourite');
  end if;
end $$;

-- Dossier badges: 1 and 5 approved.
create function public.badges_on_dossier() returns trigger
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if new.status = 'approved' and new.author_id is not null then
    select count(*) into n from public.dossiers where author_id = new.author_id and status = 'approved';
    if n >= 1 then perform public.give_badge(new.author_id, 'researcher'); end if;
    if n >= 5 then perform public.give_badge(new.author_id, 'archivist'); end if;
  end if;
  return new;
end $$;
create trigger badges_dossier_trg after insert or update of status on public.dossiers
  for each row execute function public.badges_on_dossier();

create function public.badges_on_motion() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'approved' and new.submitted_by is not null then
    perform public.give_badge(new.submitted_by, 'motion-maker');
  end if;
  return new;
end $$;
create trigger badges_motion_trg after insert or update of status on public.motions
  for each row execute function public.badges_on_motion();

-- Fair Critic: 5 audience ratings given with the star form.
create function public.badges_on_rating() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.ratings where rater_id = new.rater_id and arguments is not null) >= 5 then
    perform public.give_badge(new.rater_id, 'fair-critic');
  end if;
  return new;
end $$;
create trigger badges_rating_trg after insert or update on public.ratings
  for each row execute function public.badges_on_rating();

-- Weekly streak for any user (same rule as my_streak, which only reads the caller).
create function public.streak_weeks_for(p_user uuid) returns integer
language plpgsql stable security definer set search_path = '' as $$
declare
  this_week date := date_trunc('week', now())::date;
  wk date := date_trunc('week', now())::date;
  n int := 0;
  active boolean;
  frozen boolean;
begin
  while wk > this_week - 7 * 520 loop
    select exists (select 1 from public.xp_events where user_id = p_user and at >= wk and at < wk + 7) into active;
    select exists (select 1 from public.streak_freezes where user_id = p_user and week_start = wk) into frozen;
    if active then
      n := n + 1;
    elsif not frozen and wk <> this_week then
      exit;
    end if;
    wk := wk - 7;
  end loop;
  return n;
end $$;

-- Streak badges: checked whenever XP lands, which is the only time a streak can grow.
create function public.badges_on_xp() returns trigger
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if exists (select 1 from public.profiles where id = new.user_id and role = 'student') then
    n := public.streak_weeks_for(new.user_id);
    if n >= 1 then perform public.give_badge(new.user_id, 'streak-starter'); end if;
    if n >= 4 then perform public.give_badge(new.user_id, 'iron-streak'); end if;
  end if;
  return new;
end $$;
create trigger badges_xp_trg after insert on public.xp_events
  for each row execute function public.badges_on_xp();

revoke all on function public.give_badge(uuid, text), public.award_debate_badges(uuid),
  public.badges_on_dossier(), public.badges_on_motion(), public.badges_on_rating(),
  public.streak_weeks_for(uuid), public.badges_on_xp() from public, anon, authenticated;
revoke all on function public.judge_mark_speech(uuid, uuid, boolean, boolean) from public, anon;
grant execute on function public.judge_mark_speech(uuid, uuid, boolean, boolean) to authenticated;

-- Back-fill once from what already happened.
do $$
declare r record;
begin
  for r in select debate_id from public.results where published_at is not null loop
    perform public.award_debate_badges(r.debate_id);
  end loop;
  for r in select author_id, count(*) n from public.dossiers
           where status = 'approved' and author_id is not null group by author_id loop
    perform public.give_badge(r.author_id, 'researcher');
    if r.n >= 5 then perform public.give_badge(r.author_id, 'archivist'); end if;
  end loop;
  for r in select distinct submitted_by from public.motions where status = 'approved' and submitted_by is not null loop
    perform public.give_badge(r.submitted_by, 'motion-maker');
  end loop;
  for r in select rater_id from public.ratings where arguments is not null group by rater_id having count(*) >= 5 loop
    perform public.give_badge(r.rater_id, 'fair-critic');
  end loop;
  for r in select distinct user_id from public.xp_events loop
    if public.streak_weeks_for(r.user_id) >= 1 then perform public.give_badge(r.user_id, 'streak-starter'); end if;
    if public.streak_weeks_for(r.user_id) >= 4 then perform public.give_badge(r.user_id, 'iron-streak'); end if;
  end loop;
end $$;
