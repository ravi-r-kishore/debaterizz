-- T-082: nightly job (PRD 8). One database function, nightly_run(), that a scheduler calls through the
-- Edge Function nightly-job. It is safe to run any number of times:
--  1. catch-up: re-applies XP and badge awards for every published result (both are idempotent, so
--     only awards a missed publish would have given are added: Weekly Champion, Audience Favourite);
--  2. streak rollover: writes a snapshot of each active student's streak (streak_snapshots).
-- Only the service role may run it. Students never lose points or badges here; it only adds.

create table public.streak_snapshots (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  weeks integer not null check (weeks >= 0),
  updated_on date not null
);
alter table public.streak_snapshots enable row level security;
revoke all on public.streak_snapshots from public, anon, authenticated;

-- Same rule as my_streak (T-081), for any student and any moment. Internal; not callable by the browser.
create function public.streak_for(p_user uuid, p_at timestamptz) returns integer
language plpgsql stable security definer set search_path = '' as $$
declare
  this_week date := date_trunc('week', p_at)::date;
  wk date := date_trunc('week', p_at)::date;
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

create function public.nightly_run(p_at timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  v_results int := 0;
  v_snapshots int := 0;
  w int;
begin
  if coalesce(auth.role(), current_user) not in ('service_role', 'postgres', 'supabase_admin') then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  for r in select debate_id from public.results where published_at is not null order by published_at loop
    perform public.award_debate_xp(r.debate_id);
    perform public.award_debate_badges(r.debate_id);
    v_results := v_results + 1;
  end loop;

  for r in select id from public.profiles where role = 'student' and status = 'active' loop
    w := public.streak_for(r.id, p_at);
    if w > 0 then
      insert into public.streak_snapshots (user_id, weeks, updated_on) values (r.id, w, p_at::date)
        on conflict (user_id) do update set weeks = excluded.weeks, updated_on = excluded.updated_on;
      v_snapshots := v_snapshots + 1;
    else
      delete from public.streak_snapshots where user_id = r.id;
    end if;
  end loop;

  return jsonb_build_object('results_checked', v_results, 'streaks_saved', v_snapshots);
end $$;

revoke all on function public.streak_for(uuid, timestamptz), public.nightly_run(timestamptz) from public, anon, authenticated;
grant execute on function public.streak_for(uuid, timestamptz), public.nightly_run(timestamptz) to service_role;
