-- T-080: badges (PRD 8). Weekly Champion goes to the speakers of the higher-scoring team in a debate;
-- Audience Favourite to the speaker with the best audience rating (3 or more raters). Both are awarded
-- when the result is published, once only (primary key on user_badges), and a tie gives neither.
-- badge_gallery() shows every badge as earned or locked for the signed-in person.

insert into public.badges (id, name, description) values
  ('weekly-champion', 'Weekly Champion', 'Your team scored highest from the judges in a debate.'),
  ('audience-favourite', 'Audience Favourite', 'The audience rated you the best speaker in a debate.')
on conflict (id) do nothing;

create function public.award_debate_badges(p_debate uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  prop_avg numeric; opp_avg numeric; v_side public.debate_side; v_fav uuid; v_top numeric; v_ties int;
begin
  -- team score: average judge total per speaker row, by the side the speaker was on
  select avg(s.style + s.content + s.strategy) filter (where r.side = 'prop'),
         avg(s.style + s.content + s.strategy) filter (where r.side = 'opp')
    into prop_avg, opp_avg
    from public.scores s
    join public.debate_roles r on r.debate_id = s.debate_id and r.user_id = s.speaker_id and r.role = 'speaker'
    where s.debate_id = p_debate;
  if prop_avg is not null and opp_avg is not null and prop_avg <> opp_avg then
    v_side := case when prop_avg > opp_avg then 'prop' else 'opp' end;
    insert into public.user_badges (user_id, badge_id)
      select r.user_id, 'weekly-champion'
      from public.debate_roles r join public.profiles p on p.id = r.user_id
      where r.debate_id = p_debate and r.role = 'speaker' and r.side = v_side and p.role = 'student'
      on conflict do nothing;
  end if;

  -- audience favourite: highest average rating, at least 3 raters, no tie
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
    insert into public.user_badges (user_id, badge_id)
      select v_fav, 'audience-favourite' from public.profiles where id = v_fav and role = 'student'
      on conflict do nothing;
  end if;
end $$;

create or replace function public.results_after_publish() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.published_at is not null and (tg_op = 'INSERT' or old.published_at is null) then
    perform public.award_debate_xp(new.debate_id);
    perform public.award_debate_badges(new.debate_id);
  end if;
  return null;
end $$;

create function public.badge_gallery()
returns table (id text, name text, description text, earned boolean, awarded_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.me_active() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
    select b.id, b.name, b.description, (u.user_id is not null), u.awarded_at
    from public.badges b
    left join public.user_badges u on u.badge_id = b.id and u.user_id = auth.uid()
    order by (u.user_id is null), b.name;
end $$;

revoke all on function public.award_debate_badges(uuid), public.badge_gallery() from public, anon;
grant execute on function public.badge_gallery() to authenticated;
