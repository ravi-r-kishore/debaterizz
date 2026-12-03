-- T-093: operator tools base (OPERATOR-CONSOLE O-40, O-41, O-90 to O-93). Data side; screens follow.
--  audit_log_search / audit_log_csv   filters (actor, action, target, dates), escaped search, paging, CSV export
--  record_lookup / lookup_log         "who looked at which family record, and why" (reason required)
--  mark_log_reviewed / log_review_status   the Deputy's monthly tick (logged)
--  appoint_council / remove_council / council_terms_ending   council terms with dates
-- Mentor approvals already exist (pending_mentors, recommend_mentor, decide_mentor, T-027).
-- Every function needs a seat holder (operator or deputy) signed in with the authenticator app (is_seat_mfa).
-- The audit log stays append-only (T-015): nothing here can edit or delete it. It holds ids, not names.

create function public.require_seat() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.is_seat_mfa() then
    raise exception 'admin sign-in with the authenticator app is required' using errcode = '42501';
  end if;
end $$;
revoke all on function public.require_seat() from public, anon, authenticated;

-- Escape LIKE wildcards so a search for "%" matches only a real percent sign.
create function public.like_escape(p text) returns text
language sql immutable set search_path = '' as $$
  select replace(replace(replace(p, '\', '\\'), '%', '\%'), '_', '\_')
$$;
revoke all on function public.like_escape(text) from public, anon, authenticated;

create function public.audit_log_search(p_actor uuid, p_action text, p_target text, p_from timestamptz,
  p_to timestamptz, p_q text, p_limit integer, p_offset integer)
returns table (id bigint, at timestamptz, actor uuid, action text, target text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_seat();
  return query
    select a.id, a.at, a.actor, a.action, a.target from public.audit_log a
    where (p_actor is null or a.actor = p_actor)
      and (p_action is null or p_action = '' or a.action = p_action)
      and (p_target is null or p_target = '' or a.target like '%' || public.like_escape(p_target) || '%')
      and (p_from is null or a.at >= p_from)
      and (p_to is null or a.at <= p_to)
      and (p_q is null or p_q = '' or a.action like '%' || public.like_escape(p_q) || '%'
           or a.target like '%' || public.like_escape(p_q) || '%')
    order by a.at desc, a.id desc
    limit least(greatest(coalesce(p_limit, 50), 1), 10000) offset greatest(coalesce(p_offset, 0), 0);
end $$;

-- One CSV cell: quote if needed, and defang a leading = + - @ so a spreadsheet will not run it as a formula.
create function public.csv_cell(p text) returns text
language sql immutable set search_path = '' as $$
  select case when p is null then ''
    else '"' || replace(case when p ~ '^[=+\-@\t\r]' then '''' || p else p end, '"', '""') || '"' end
$$;
revoke all on function public.csv_cell(text) from public, anon, authenticated;

create function public.audit_log_csv(p_actor uuid, p_action text, p_target text, p_from timestamptz,
  p_to timestamptz, p_q text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  out text;
begin
  perform public.require_seat();
  select 'id,at,actor,action,target' || coalesce(E'\n' || string_agg(
      s.id::text || ',' || public.csv_cell(s.at::text) || ',' || public.csv_cell(s.actor::text) || ','
      || public.csv_cell(s.action) || ',' || public.csv_cell(s.target), E'\n' order by s.at desc, s.id desc), '')
    into out
    from public.audit_log_search(p_actor, p_action, p_target, p_from, p_to, p_q, 10000, 0) s;
  -- the export itself is recorded
  insert into public.audit_log (actor, action, target) values (auth.uid(), 'audit_export', null);
  return out;
end $$;

-- Lookup reasons (O-91). T-093b calls record_lookup before showing a family record.
create table public.lookup_reasons (
  id bigint generated always as identity primary key,
  actor uuid references public.profiles (id) on delete set null,
  subject uuid not null,
  reason text not null check (char_length(reason) between 10 and 300),
  at timestamptz not null default now()
);
alter table public.lookup_reasons enable row level security;
revoke all on public.lookup_reasons from public, anon, authenticated;

create function public.record_lookup(p_subject uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r text := btrim(coalesce(p_reason, ''));
begin
  perform public.require_seat();
  if char_length(r) < 10 or char_length(r) > 300 then
    raise exception 'give a reason of 10 to 300 characters' using errcode = 'P0001';
  end if;
  insert into public.lookup_reasons (actor, subject, reason) values (auth.uid(), p_subject, r);
  insert into public.audit_log (actor, action, target) values (auth.uid(), 'lookup', 'profiles:' || p_subject);
end $$;

create function public.lookup_log(p_limit integer, p_offset integer)
returns table (at timestamptz, actor uuid, subject uuid, reason text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_seat();
  return query select l.at, l.actor, l.subject, l.reason from public.lookup_reasons l
    order by l.at desc, l.id desc
    limit least(greatest(coalesce(p_limit, 50), 1), 200) offset greatest(coalesce(p_offset, 0), 0);
end $$;

-- Monthly review (O-93): the Deputy ticks once a month.
create table public.log_reviews (
  month date primary key,
  reviewer uuid references public.profiles (id) on delete set null,
  at timestamptz not null default now()
);
alter table public.log_reviews enable row level security;
revoke all on public.log_reviews from public, anon, authenticated;

create function public.mark_log_reviewed() returns void
language plpgsql security definer set search_path = '' as $$
declare
  m date := date_trunc('month', now() at time zone 'Asia/Kolkata')::date;
begin
  perform public.require_seat();
  if not exists (select 1 from public.staff_seats where profile_id = auth.uid() and seat = 'deputy') then
    raise exception 'only the Deputy can tick the monthly review' using errcode = '42501';
  end if;
  insert into public.log_reviews (month, reviewer) values (m, auth.uid()) on conflict (month) do nothing;
  if found then
    insert into public.audit_log (actor, action, target) values (auth.uid(), 'log_reviewed', to_char(m, 'YYYY-MM'));
  end if;
end $$;

create function public.log_review_status() returns table (reviewed_this_month boolean, last_reviewed timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_seat();
  return query select
    exists (select 1 from public.log_reviews where month = date_trunc('month', now() at time zone 'Asia/Kolkata')::date),
    (select max(r.at) from public.log_reviews r);
end $$;

-- Council terms (O-41).
create table public.council_terms (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  term_start date not null,
  term_end date not null,
  check (term_end >= term_start)
);
alter table public.council_terms enable row level security;
revoke all on public.council_terms from public, anon, authenticated;

create function public.appoint_council(p_user uuid, p_start date, p_end date) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_seat();
  if p_start is null or p_end is null or p_end < p_start then
    raise exception 'the term must have a start and an end date, end not before start' using errcode = '22023';
  end if;
  -- checks consent, role and status, and writes the audit row
  perform public.set_council_member(p_user, true);
  insert into public.council_terms (user_id, term_start, term_end) values (p_user, p_start, p_end)
    on conflict (user_id) do update set term_start = excluded.term_start, term_end = excluded.term_end;
end $$;

create function public.remove_council(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_seat();
  perform public.set_council_member(p_user, false);
  delete from public.council_terms where user_id = p_user;
end $$;

create function public.council_terms_ending(p_days integer)
returns table (user_id uuid, display_name text, term_end date)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_seat();
  return query select t.user_id, p.display_name, t.term_end
    from public.council_terms t join public.profiles p on p.id = t.user_id
    where t.term_end <= current_date + greatest(coalesce(p_days, 30), 0)
    order by t.term_end;
end $$;

revoke all on function public.audit_log_search(uuid, text, text, timestamptz, timestamptz, text, integer, integer),
  public.audit_log_csv(uuid, text, text, timestamptz, timestamptz, text), public.record_lookup(uuid, text),
  public.lookup_log(integer, integer), public.mark_log_reviewed(), public.log_review_status(),
  public.appoint_council(uuid, date, date), public.remove_council(uuid), public.council_terms_ending(integer)
  from public, anon;
grant execute on function public.audit_log_search(uuid, text, text, timestamptz, timestamptz, text, integer, integer),
  public.audit_log_csv(uuid, text, text, timestamptz, timestamptz, text), public.record_lookup(uuid, text),
  public.lookup_log(integer, integer), public.mark_log_reviewed(), public.log_review_status(),
  public.appoint_council(uuid, date, date), public.remove_council(uuid), public.council_terms_ending(integer)
  to authenticated;
