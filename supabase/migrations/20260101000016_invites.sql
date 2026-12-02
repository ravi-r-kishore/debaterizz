-- T-021: invite codes. Council issues single-use codes (10 random characters, 14 days).
-- Redeeming is rate-limited per user and across the whole site. Wrong guesses are logged
-- in a table no client can read, and the function returns a status text instead of raising,
-- so the log row is kept.

alter table public.invites add column expires_at timestamptz not null default (now() + interval '14 days');

-- Codes are only created by issue_invite(); no direct inserts.
drop policy invites_insert on public.invites;
revoke insert on public.invites from authenticated;

create table public.invite_attempts (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  at timestamptz not null default now()
);
alter table public.invite_attempts enable row level security;
create index invite_attempts_user_idx on public.invite_attempts (user_id, at);
revoke all on public.invite_attempts from anon, authenticated;

create function public.issue_invite() returns text
language plpgsql security definer set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; -- 32 characters, none look alike
  bytes bytea;
  new_code text;
  i int;
begin
  if not public.is_council() then
    raise exception 'only the council can issue invites' using errcode = '42501';
  end if;
  loop
    bytes := extensions.gen_random_bytes(10);
    new_code := '';
    for i in 0 .. 9 loop
      new_code := new_code || substr(alphabet, (get_byte(bytes, i) % 32) + 1, 1);
    end loop;
    begin
      insert into public.invites (code, issued_by) values (new_code, auth.uid());
      return new_code;
    exception when unique_violation then
      null; -- extremely unlikely; try another code
    end;
  end loop;
end $$;

-- Returns 'ok', 'invalid' or 'locked'.
create function public.redeem_invite(p_code text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  norm text := upper(btrim(coalesce(p_code, '')));
  hit text;
begin
  if me is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  if (select count(*) from public.invite_attempts where user_id = me and at > now() - interval '15 minutes') >= 5
     or (select count(*) from public.invite_attempts where at > now() - interval '15 minutes') >= 100 then
    return 'locked';
  end if;
  if norm ~ '^[A-HJ-NP-Z2-9]{10}$' then
    update public.invites set used_by = me, used_at = now()
      where code = norm and used_by is null and expires_at > now()
      returning code into hit;
    if hit is not null then
      return 'ok';
    end if;
  end if;
  insert into public.invite_attempts (user_id) values (me);
  return 'invalid';
end $$;

revoke all on function public.issue_invite(), public.redeem_invite(text) from public, anon;
grant execute on function public.issue_invite(), public.redeem_invite(text) to authenticated;
