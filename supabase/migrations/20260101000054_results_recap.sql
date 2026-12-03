-- T-072: results and recap (PRD 3.6). The chair (a moderator on the debate) or an acting council
-- member writes a short human recap with save_recap. The recap goes through the review queue as an
-- item of type "recap"; approving it (review_decide) sets results.published_at. Publishing is the
-- reveal: the existing scores_read policy then shows each speaker their own scores. Publishing also
-- awards debate XP once per person (settings xp_speak, xp_feedback, xp_watch from the council tools).
-- Results are no longer written directly by anyone signed in: save_recap and review_decide only.

alter table public.xp_events add column debate_id uuid references public.debates (id) on delete cascade;
create unique index xp_events_once_per_debate on public.xp_events (user_id, kind, debate_id) where debate_id is not null;

revoke insert, update on public.results from authenticated;

create function public.xp_setting(p_key text) returns integer
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select (s.value #>> '{}')::int from public.settings s where s.key = p_key and jsonb_typeof(s.value) = 'number'),
    (select b.default_val from public.council_setting_bounds b where b.key = p_key),
    0)
$$;

create function public.save_recap(p_debate uuid, p_winner public.debate_side, p_recap text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  d public.debates;
  txt text := btrim(coalesce(p_recap, ''));
  v_winner public.debate_side := p_winner;
  prop_n int; opp_n int;
begin
  select * into d from public.debates where id = p_debate;
  if auth.uid() is null or not public.me_active() or not found or not (
       public.council_can_act()
       or coalesce(d.chair_id = auth.uid(), false)
       or exists (select 1 from public.debate_roles where debate_id = p_debate and user_id = auth.uid() and role = 'moderator')) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if d.status not in ('live', 'finished') then
    raise exception 'the recap opens when the debate starts' using errcode = 'P0001';
  end if;
  if public.result_is_published(p_debate) then
    raise exception 'the result is published, so the recap is locked' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.review_items where item_type = 'recap' and item_id = p_debate and state = 'pending_review') then
    raise exception 'the recap is waiting for review' using errcode = 'P0001';
  end if;
  if txt = '' then
    raise exception 'write a short recap' using errcode = 'P0001';
  end if;
  if char_length(txt) > 2000 then
    raise exception 'the recap is limited to 2000 characters' using errcode = 'P0001';
  end if;
  if v_winner is null then
    select count(*) filter (where winner_side = 'prop'), count(*) filter (where winner_side = 'opp')
      into prop_n, opp_n from public.judge_picks where debate_id = p_debate;
    v_winner := case when prop_n > opp_n then 'prop' when opp_n > prop_n then 'opp' end;
    if v_winner is null then
      raise exception 'the judges have not picked a winner yet' using errcode = 'P0001';
    end if;
  end if;
  insert into public.results (debate_id, winner_side, recap_md) values (p_debate, v_winner, txt)
    on conflict (debate_id) do update set winner_side = excluded.winner_side, recap_md = excluded.recap_md;
  insert into public.audit_log (actor, action, target) values (auth.uid(), 'recap_saved', 'debate:' || p_debate);
end $$;

-- Debate XP, once per person per debate. Staff (moderators, judges) earn none here.
create function public.award_debate_xp(p_debate uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.xp_events (user_id, kind, points, debate_id)
    select r.user_id, 'speak', public.xp_setting('xp_speak'), p_debate
    from public.debate_roles r join public.profiles p on p.id = r.user_id
    where r.debate_id = p_debate and r.role = 'speaker' and p.role = 'student'
    on conflict do nothing;
  insert into public.xp_events (user_id, kind, points, debate_id)
    select distinct s.speaker_id, 'feedback', public.xp_setting('xp_feedback'), p_debate
    from public.scores s join public.profiles p on p.id = s.speaker_id
    where s.debate_id = p_debate and p.role = 'student' and btrim(coalesce(s.feedback, '')) <> ''
    on conflict do nothing;
  insert into public.xp_events (user_id, kind, points, debate_id)
    select r.user_id, 'watch', public.xp_setting('xp_watch'), p_debate
    from public.debate_roles r join public.profiles p on p.id = r.user_id
    where r.debate_id = p_debate and r.role = 'audience' and p.role = 'student'
    on conflict do nothing;
end $$;

create function public.results_after_publish() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.published_at is not null and (tg_op = 'INSERT' or old.published_at is null) then
    perform public.award_debate_xp(new.debate_id);
  end if;
  return null;
end $$;
create trigger results_publish_xp after insert or update of published_at on public.results
  for each row execute function public.results_after_publish();

revoke all on function public.xp_setting(text), public.save_recap(uuid, public.debate_side, text),
  public.award_debate_xp(uuid), public.results_after_publish() from public, anon;
grant execute on function public.save_recap(uuid, public.debate_side, text) to authenticated;
