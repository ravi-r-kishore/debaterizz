-- T-100: metrics_daily nightly job and the Insights read (PRD 13.1).
-- Totals only. No person, no event trail. A count of 1 to 4 is never stored: the row holds 0 and small = true,
-- so even a council member reading the table directly cannot see it. No metric is published both as a total and
-- by band, so a hidden number cannot be worked out by subtraction.

alter table public.metrics_daily add column small boolean not null default false;

-- Internal helper. Stores one number; counts under 5 become 0 + small.
create function public.metric_put(p_date date, p_metric text, p_band public.age_band, p_raw bigint, p_is_count boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  hide boolean := p_is_count and p_raw between 1 and 4;
begin
  insert into public.metrics_daily (date, metric, band, value, small)
  values (p_date, p_metric, p_band, case when hide then 0 else p_raw end, hide)
  on conflict (date, metric, band) do update set value = excluded.value, small = excluded.small;
end $$;

create function public.metrics_run(p_date date default current_date) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  b public.age_band;
  v_since timestamptz := p_date - 30;
  v_week timestamptz := p_date - 7;
begin
  if coalesce(auth.role(), current_user) not in ('service_role', 'postgres', 'supabase_admin') then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  -- Reach, by band only
  foreach b in array enum_range(null::public.age_band) loop
    perform public.metric_put(p_date, 'students_registered', b,
      (select count(*) from public.profiles where role = 'student' and status = 'active' and band = b), true);
    perform public.metric_put(p_date, 'students_active_30d', b,
      (select count(distinct x.uid) from (
         select dr.user_id as uid from public.debate_roles dr join public.debates d on d.id = dr.debate_id
           where d.starts_at >= v_since
         union select user_id from public.topic_votes where at >= v_since
         union select author_id from public.dossiers where author_id is not null and created_at >= v_since
       ) x join public.profiles p on p.id = x.uid where p.role = 'student' and p.band = b), true);
  end loop;

  -- Consent health
  perform public.metric_put(p_date, 'consents_active', null,
    (select count(*) from public.families where consented_at is not null and revoked_at is null), true);
  perform public.metric_put(p_date, 'consents_revoked', null,
    (select count(*) from public.families where revoked_at is not null), true);
  perform public.metric_put(p_date, 'consent_photo_on', null,
    (select count(*) from public.families where revoked_at is null and (consent_scope ->> 'photo') = 'true'), true);
  perform public.metric_put(p_date, 'consent_chat_on', null,
    (select count(*) from public.families where revoked_at is null and (consent_scope ->> 'chat') = 'true'), true);
  perform public.metric_put(p_date, 'consent_leaderboard_on', null,
    (select count(*) from public.families where revoked_at is null and (consent_scope ->> 'leaderboard') = 'true'), true);

  -- Debates and return rate
  perform public.metric_put(p_date, 'debates_held_7d', null,
    (select count(*) from public.debates where status = 'finished' and starts_at >= v_week), true);
  perform public.metric_put(p_date, 'debates_held_total', null,
    (select count(*) from public.debates where status = 'finished'), true);
  perform public.metric_put(p_date, 'students_joined_one', null,
    (select count(*) from (select dr.user_id from public.debate_roles dr
       join public.debates d on d.id = dr.debate_id and d.status = 'finished'
       group by dr.user_id having count(distinct dr.debate_id) >= 1) t), true);
  perform public.metric_put(p_date, 'students_returned', null,
    (select count(*) from (select dr.user_id from public.debate_roles dr
       join public.debates d on d.id = dr.debate_id and d.status = 'finished'
       group by dr.user_id having count(distinct dr.debate_id) >= 2) t), true);

  -- Content
  perform public.metric_put(p_date, 'motions_proposed', null, (select count(*) from public.motions), true);
  perform public.metric_put(p_date, 'motions_approved', null, (select count(*) from public.motions where status = 'approved'), true);
  perform public.metric_put(p_date, 'motions_rejected', null, (select count(*) from public.motions where status = 'rejected'), true);
  perform public.metric_put(p_date, 'dossiers_approved', null, (select count(*) from public.dossiers where status = 'approved'), true);
  perform public.metric_put(p_date, 'resources_added', null, (select count(*) from public.resources), true);
  perform public.metric_put(p_date, 'topic_votes_cast', null, (select count(*) from public.topic_votes), true);

  -- Review queue
  perform public.metric_put(p_date, 'review_waiting', null,
    (select count(*) from public.review_items where state = 'pending_review'), true);
  perform public.metric_put(p_date, 'review_oldest_hours', null,
    coalesce((select floor(extract(epoch from (p_date::timestamptz - min(submitted_at))) / 3600)::bigint
       from public.review_items where state = 'pending_review' and submitted_at < p_date::timestamptz), 0), false);
  perform public.metric_put(p_date, 'review_decided_48h_share', null,
    coalesce((select round(100.0 * count(*) filter (where decided_at - submitted_at <= interval '48 hours') / nullif(count(*), 0))::bigint
       from public.review_items where decided_at is not null and decided_at >= v_since), 0), false);

  -- Safety
  perform public.metric_put(p_date, 'reports_opened_7d', null, (select count(*) from public.reports where created_at >= v_week), true);
  perform public.metric_put(p_date, 'reports_open_over_24h', null,
    (select count(*) from public.reports where status in ('open', 'in_review') and created_at < p_date::timestamptz - interval '24 hours'), true);
  perform public.metric_put(p_date, 'chat_blocked_7d', null,
    (select count(*) from public.chat_messages where blocked and at >= v_week), true);

  -- Engagement
  perform public.metric_put(p_date, 'xp_awarded_7d', null, coalesce((select sum(points) from public.xp_events where at >= v_week), 0), false);
  perform public.metric_put(p_date, 'badges_earned_7d', null, (select count(*) from public.user_badges where awarded_at >= v_week), true);
  perform public.metric_put(p_date, 'streak_holders', null, (select count(*) from public.streak_snapshots), true);

  return (select count(*)::int from public.metrics_daily where date = p_date);
end $$;

-- The Insights page reads through this: latest night only, small counts come back empty, nothing about a person.
create function public.insights_read()
returns table (date date, metric text, band public.age_band, value bigint, small boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not coalesce(public.is_council(), false) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
    select m.date, m.metric, m.band, case when m.small then null else m.value end, m.small
    from public.metrics_daily m
    where m.date = (select max(x.date) from public.metrics_daily x)
    order by m.metric, m.band;
end $$;

revoke all on function public.metric_put(date, text, public.age_band, bigint, boolean),
  public.metrics_run(date), public.insights_read() from public, anon, authenticated;
grant execute on function public.metrics_run(date) to service_role;
grant execute on function public.insights_read() to authenticated;
