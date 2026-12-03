-- T-081: weekly streak and leaderboards (PRD 8). A streak counts consecutive weeks (Monday start) with
-- any XP activity. A quiet current week is skipped (never a loss); an "exam week" freeze bridges a
-- week without adding to the count. Leaderboards list display name, XP and badge count only (no
-- photos), and only students whose parent turned the leaderboard switch on (consent_scope.leaderboard);
-- a child who is not on the board does not see it either.

create table public.streak_freezes (
  user_id uuid not null references public.profiles (id) on delete cascade,
  week_start date not null,
  primary key (user_id, week_start)
);
alter table public.streak_freezes enable row level security;
revoke all on public.streak_freezes from public, anon, authenticated;
create policy streak_freezes_own on public.streak_freezes for select to authenticated using (user_id = auth.uid());
grant select on public.streak_freezes to authenticated;

create function public.set_exam_week_freeze() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.me_active() or not public.is_student() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  insert into public.streak_freezes (user_id, week_start) values (auth.uid(), date_trunc('week', now())::date)
    on conflict do nothing;
end $$;

create function public.my_streak() returns integer
language plpgsql stable security definer set search_path = '' as $$
declare
  this_week date := date_trunc('week', now())::date;
  wk date := date_trunc('week', now())::date;
  n int := 0;
  active boolean;
  frozen boolean;
begin
  if auth.uid() is null or not public.me_active() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  while wk > this_week - 7 * 520 loop
    select exists (select 1 from public.xp_events where user_id = auth.uid() and at >= wk and at < wk + 7) into active;
    select exists (select 1 from public.streak_freezes where user_id = auth.uid() and week_start = wk) into frozen;
    if active then
      n := n + 1;
    elsif not frozen and wk <> this_week then
      exit;
    end if;
    wk := wk - 7;
  end loop;
  return n;
end $$;

create function public.leaderboard_on(p_child uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.families f where f.child_id = p_child and f.revoked_at is null
    and coalesce((f.consent_scope ->> 'leaderboard')::boolean, false))
$$;

create function public.leaderboard(p_scope text) returns table (name text, xp bigint, badges bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.me_active() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_scope not in ('global', 'week') then
    raise exception 'unknown leaderboard' using errcode = 'P0001';
  end if;
  if public.is_student() and not public.leaderboard_on(auth.uid()) then
    return;
  end if;
  return query
    select p.display_name, coalesce(sum(e.points), 0)::bigint,
           (select count(*) from public.user_badges b where b.user_id = p.id)::bigint
    from public.profiles p
    left join public.xp_events e on e.user_id = p.id
      and (p_scope = 'global' or e.at >= date_trunc('week', now()))
    where p.role = 'student' and p.status = 'active' and public.leaderboard_on(p.id)
    group by p.id, p.display_name
    having p_scope = 'global' or coalesce(sum(e.points), 0) > 0
    order by 2 desc, 1
    limit 50;
end $$;

revoke all on function public.set_exam_week_freeze(), public.my_streak(), public.leaderboard(text), public.leaderboard_on(uuid) from public, anon;
grant execute on function public.set_exam_week_freeze(), public.my_streak(), public.leaderboard(text) to authenticated;
