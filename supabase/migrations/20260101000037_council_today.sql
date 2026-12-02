-- T-046b: council Today screen, cover and the 5-day escalation (COUNCIL-CONSOLE C-10 to C-12, C-29).
--   council_today()          counts for the Today cards; who is active and who is away
--   council_set_away(date)   "away until" on my own row
--   council_my_decisions()   what I decided in the last 30 days, no rankings
--   flag_overdue_reviews(now) puts an in-app notice in front of every Operator and Deputy for each
--                            item waiting over 5 days and not claimed. Safe to run again (no repeats).
--   my_staff_notices / mark_staff_notices_read   the notices screen
-- Notices say only that an item is overdue; they never carry the item's text, a name or a reason.
-- Children have no email, so notices are in-app only. The email to the Operator waits for H-5.

alter table public.council_onboarding add column away_until date;

create table public.staff_notices (
  id bigint generated always as identity primary key,
  to_profile uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('overdue_review')),
  ref text not null,
  body text not null check (char_length(body) <= 200),
  created_at timestamptz not null default now(),
  read_at timestamptz,
  unique (to_profile, kind, ref)
);
alter table public.staff_notices enable row level security;
revoke all on public.staff_notices from public, anon, authenticated;

create function public.council_today() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_queue int;
  v_oldest int;
  v_overdue int;
begin
  if auth.uid() is null or not public.council_can_view() then
    raise exception 'council area needs the authenticator app' using errcode = '42501';
  end if;
  select count(*)::int,
         coalesce((extract(epoch from (now() - min(submitted_at))) / 3600)::int, 0),
         count(*) filter (where submitted_at < now() - interval '5 days'
                            and not coalesce(claimed_until > now(), false))::int
    into v_queue, v_oldest, v_overdue
    from public.review_items where state = 'pending_review';
  return jsonb_build_object(
    'queue_count', v_queue,
    'oldest_hours', v_oldest,
    'overdue_count', v_overdue,
    'reports_open', (select count(*)::int from public.reports where status = 'open'),
    'debates_need_roster', (select count(*)::int from public.debates d
      where d.starts_at between now() and now() + interval '7 days'
        and not exists (select 1 from public.debate_roles r where r.debate_id = d.id)),
    'codes_expiring', (select count(*)::int from public.invites
      where used_by is null and expires_at between now() and now() + interval '3 days'),
    'active_members', coalesce((select jsonb_agg(p.display_name order by p.display_name)
      from public.profiles p left join public.council_onboarding o on o.profile_id = p.id
      where p.role = 'council' and p.status = 'active'
        and (o.away_until is null or o.away_until < current_date)), '[]'::jsonb),
    'away_members', coalesce((select jsonb_agg(jsonb_build_object('name', p.display_name, 'until', o.away_until)
        order by p.display_name)
      from public.profiles p join public.council_onboarding o on o.profile_id = p.id
      where p.role = 'council' and p.status = 'active' and o.away_until >= current_date), '[]'::jsonb));
end $$;

create function public.council_set_away(p_until date) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null or not public.council_can_view() then
    raise exception 'council area needs the authenticator app' using errcode = '42501';
  end if;
  if p_until is not null and (p_until < current_date or p_until > current_date + 120) then
    raise exception 'pick a date from today to 120 days ahead' using errcode = '22023';
  end if;
  insert into public.council_onboarding (profile_id, away_until) values (uid, p_until)
    on conflict (profile_id) do update set away_until = excluded.away_until;
end $$;

create function public.council_my_decisions()
returns table (id uuid, item_type text, title text, state text, decided_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.council_can_view() then
    raise exception 'council area needs the authenticator app' using errcode = '42501';
  end if;
  return query
    select q.id, q.item_type, public.review_title(q.item_type, q.item_id), q.state, q.decided_at
    from public.review_items q
    where q.reviewer_id = auth.uid() and q.state <> 'pending_review' and q.decided_at > now() - interval '30 days'
    order by q.decided_at desc limit 100;
end $$;

-- p_now is a parameter so a test can move the clock. Returns how many new notices were written.
create function public.flag_overdue_reviews(p_now timestamptz default now()) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  n integer;
begin
  if not (public.is_operator_mfa() or coalesce(auth.role(), '') = 'service_role') then
    raise exception 'only the operator or the scheduled job can do this' using errcode = '42501';
  end if;
  with ins as (
    insert into public.staff_notices (to_profile, kind, ref, body)
    select o.id, 'overdue_review', q.id::text, 'An item has waited more than 5 days for review.'
    from public.review_items q
    cross join (select id from public.profiles where role = 'operator' and status = 'active') o
    where q.state = 'pending_review'
      and q.submitted_at < p_now - interval '5 days'
      and not coalesce(q.claimed_until > p_now, false)
    on conflict (to_profile, kind, ref) do nothing
    returning 1)
  select count(*)::int into n from ins;
  return n;
end $$;

create function public.my_staff_notices() returns table (id bigint, body text, created_at timestamptz, is_read boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.is_operator_mfa() then
    raise exception 'only the operator or deputy' using errcode = '42501';
  end if;
  return query select n.id, n.body, n.created_at, n.read_at is not null
    from public.staff_notices n where n.to_profile = auth.uid() order by n.created_at desc limit 100;
end $$;

create function public.mark_staff_notices_read() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.is_operator_mfa() then
    raise exception 'only the operator or deputy' using errcode = '42501';
  end if;
  update public.staff_notices set read_at = now() where to_profile = auth.uid() and read_at is null;
end $$;

revoke all on function public.council_today() from public, anon;
revoke all on function public.council_set_away(date) from public, anon;
revoke all on function public.council_my_decisions() from public, anon;
revoke all on function public.flag_overdue_reviews(timestamptz) from public, anon;
revoke all on function public.my_staff_notices() from public, anon;
revoke all on function public.mark_staff_notices_read() from public, anon;
grant execute on function public.council_today() to authenticated;
grant execute on function public.council_set_away(date) to authenticated;
grant execute on function public.council_my_decisions() to authenticated;
grant execute on function public.flag_overdue_reviews(timestamptz) to authenticated, service_role;
grant execute on function public.my_staff_notices() to authenticated;
grant execute on function public.mark_staff_notices_read() to authenticated;
