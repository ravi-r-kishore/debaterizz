-- T-023: failed child-login log, keyed by username text (real or not) so lockout reveals nothing.
-- Only the child-login function (service role) can touch it. No IP address or other personal data is kept.

create table public.child_login_failures (
  id bigint generated always as identity primary key,
  username text not null check (char_length(username) <= 20),
  at timestamptz not null default now()
);
alter table public.child_login_failures enable row level security;
revoke all on public.child_login_failures from anon, authenticated;
create index child_login_failures_idx on public.child_login_failures (username, at);

create function public.child_login_recent_failures(p_username text) returns int
language sql security definer set search_path = '' as $$
  select count(*)::int from public.child_login_failures
  where username = p_username and at > now() - interval '15 minutes'
$$;

create function public.child_login_record_failure(p_username text) returns void
language sql security definer set search_path = '' as $$
  insert into public.child_login_failures (username) values (left(p_username, 20));
$$;

create function public.child_login_clear_failures(p_username text) returns void
language sql security definer set search_path = '' as $$
  delete from public.child_login_failures where username = p_username;
$$;

revoke all on function public.child_login_recent_failures(text), public.child_login_record_failure(text),
  public.child_login_clear_failures(text) from public, anon, authenticated;
grant execute on function public.child_login_recent_failures(text), public.child_login_record_failure(text),
  public.child_login_clear_failures(text) to service_role;
