-- T-052: debate list and roster display. Same visibility as the debates and debate_roles policies:
-- active users only, and a mentor sees only debates they are rostered on.
-- The roster shows display names, sides and positions and nothing else.

create function public.list_debates(p_filter text, p_page int default 1)
returns table (id uuid, motion_text text, starts_at timestamptz, status public.debate_status,
               judges_needed smallint, speaker_seats_left int, total int)
language plpgsql stable security definer set search_path = '' as $$
declare v_page int := greatest(coalesce(p_page, 1), 1);
begin
  if auth.uid() is null or not public.me_active() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_filter is null or p_filter not in ('upcoming', 'live', 'past') then
    raise exception 'unknown filter' using errcode = '22023';
  end if;
  return query
    with visible as (
      select d.* from public.debates d
      where (not public.is_mentor() or public.is_rostered(d.id))
        and case p_filter
              when 'upcoming' then d.status in ('scheduled', 'open')
              when 'live' then d.status = 'live'
              else d.status in ('finished', 'cancelled') end
    )
    select v.id, m.text, v.starts_at, v.status, v.judges_needed,
           6 - (select count(*)::int from public.debate_roles r where r.debate_id = v.id and r.role = 'speaker'),
           (select count(*)::int from visible)
    from visible v join public.motions m on m.id = v.motion_id
    order by case when p_filter = 'past' then null else v.starts_at end asc,
             case when p_filter = 'past' then v.starts_at end desc
    limit 12 offset (v_page - 1) * 12;
end $$;

create function public.debate_roster(p_debate uuid)
returns table (user_id uuid, display_name text, role text, side public.debate_side, "position" smallint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.me_active() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if public.is_mentor() and not public.is_rostered(p_debate) then
    return;
  end if;
  return query
    select r.user_id, p.display_name, r.role, r.side, r.position
    from public.debate_roles r join public.profiles p on p.id = r.user_id
    where r.debate_id = p_debate
    order by r.role, r.side, r.position;
end $$;

-- the caller's own sign-up on one debate (kind and status), so the page can show the right button
create function public.my_signup(p_debate uuid)
returns table (kind text, preferred_side public.debate_side, status public.signup_status)
language sql stable security definer set search_path = '' as $$
  select s.kind, s.preferred_side, s.status from public.signups s
  where s.debate_id = p_debate and s.user_id = auth.uid() and public.me_active();
$$;

revoke all on function public.list_debates(text, int) from public, anon;
revoke all on function public.debate_roster(uuid) from public, anon;
revoke all on function public.my_signup(uuid) from public, anon;
grant execute on function public.list_debates(text, int), public.debate_roster(uuid), public.my_signup(uuid) to authenticated;
