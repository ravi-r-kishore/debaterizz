-- T-071: audience ratings (PRD 3.6). A rostered student rates each speaker 1 to 5 for arguments,
-- delivery and persuasiveness. No free text. One rating per person per speaker. The average is shown
-- only once 3 or more people rated; individual rows stay private (own rows and council). Ratings are
-- written only through rate_speaker. "score" keeps the rounded overall rating for older readers.

alter table public.ratings
  add column arguments smallint check (arguments between 1 and 5),
  add column delivery smallint check (delivery between 1 and 5),
  add column persuasiveness smallint check (persuasiveness between 1 and 5);

revoke insert on public.ratings from authenticated;

create function public.rate_speaker(p_debate uuid, p_speaker uuid, p_arguments int, p_delivery int, p_persuasiveness int)
returns void
language plpgsql security definer set search_path = '' as $$
declare d public.debates;
begin
  if auth.uid() is null or not public.me_active() or not public.is_student() or not public.is_rostered(p_debate) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select * into d from public.debates where id = p_debate;
  if d.status not in ('live', 'finished') then
    raise exception 'ratings open when the debate starts' using errcode = 'P0001';
  end if;
  if p_arguments is null or p_delivery is null or p_persuasiveness is null
     or p_arguments not between 1 and 5 or p_delivery not between 1 and 5 or p_persuasiveness not between 1 and 5 then
    raise exception 'each rating is 1 to 5' using errcode = 'P0001';
  end if;
  if p_speaker = auth.uid() then
    raise exception 'you cannot rate yourself' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.debate_roles where debate_id = p_debate and user_id = p_speaker and role = 'speaker') then
    raise exception 'only speakers are rated' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.ratings where debate_id = p_debate and speaker_id = p_speaker and rater_id = auth.uid()) then
    raise exception 'you have already rated this speaker' using errcode = 'P0001';
  end if;
  insert into public.ratings (debate_id, speaker_id, rater_id, score, arguments, delivery, persuasiveness)
    values (p_debate, p_speaker, auth.uid(), round((p_arguments + p_delivery + p_persuasiveness) / 3.0),
      p_arguments, p_delivery, p_persuasiveness);
end $$;

-- Per speaker: how many rated and, only when 3 or more did, the averages. No rater identities.
create function public.speaker_rating_summary(p_debate uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.me_active() or not (public.is_rostered(p_debate) or public.council_can_view()) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'speaker_id', r.user_id, 'side', r.side, 'position', r.position,
      'raters', coalesce(a.n, 0),
      'average', case when coalesce(a.n, 0) >= 3 then jsonb_build_object(
        'arguments', round(a.arg, 1), 'delivery', round(a.del, 1), 'persuasiveness', round(a.per, 1)) end)
      order by r.side, r.position)
    from public.debate_roles r
    left join (
      select speaker_id, count(*) n, avg(arguments) arg, avg(delivery) del, avg(persuasiveness) per
      from public.ratings where debate_id = p_debate and arguments is not null group by speaker_id
    ) a on a.speaker_id = r.user_id
    where r.debate_id = p_debate and r.role = 'speaker'), '[]'::jsonb);
end $$;

revoke all on function public.rate_speaker(uuid, uuid, int, int, int), public.speaker_rating_summary(uuid) from public, anon;
grant execute on function public.rate_speaker(uuid, uuid, int, int, int), public.speaker_rating_summary(uuid) to authenticated;
