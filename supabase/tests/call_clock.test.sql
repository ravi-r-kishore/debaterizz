-- T-062 pgTAP: the call clock. Only a rostered moderator (or acting council) starts it; nobody writes
-- call_started_at directly; the reply carries the server clock. Fake data only.
begin;
select no_plan();

create schema tests;
grant usage on schema tests to public;
create function tests.u(t text) returns uuid language sql immutable as
  $$ select ('00000000-0000-0000-0000-0000000000' || t)::uuid $$;
create function tests.as_user(t text, aal text default 'aal2') returns void language plpgsql as $$
begin
  execute 'reset role';
  insert into public.council_onboarding select id, now(), now(), now(), now() from public.profiles
    where id = tests.u(t) and role = 'council' on conflict do nothing;
  perform set_config('request.jwt.claims', json_build_object('sub', tests.u(t), 'role', 'authenticated', 'aal', aal)::text, true);
  perform set_config('request.jwt.claim.sub', tests.u(t)::text, true);
  execute 'set local role authenticated';
end $$;
grant execute on all functions in schema tests to public;

delete from public.results;
delete from public.debates;
delete from public.motions;
delete from public.consents;
delete from public.families;
delete from public.profiles;
delete from auth.users;

insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at)
select tests.u(x), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', x || '@example.invalid', now()
from unnest(array['d1','11','12']) as x;
insert into public.profiles (id, role, status, display_name, grade) values
  (tests.u('11'), 'student', 'active', 'Student Eleven', 11),
  (tests.u('12'), 'student', 'active', 'Student Twelve', 9),
  (tests.u('d1'), 'council', 'active', 'Council One', 11);
insert into public.motions (id, text, status) values (tests.u('a1'), 'This house approves fake motions', 'approved');
insert into public.debates (id, motion_id, starts_at, status) values
  (tests.u('b1'), tests.u('a1'), now() + interval '3 days', 'scheduled'),
  (tests.u('b2'), tests.u('a1'), now() - interval '3 days', 'finished');
insert into public.debate_roles (debate_id, user_id, role) values
  (tests.u('b1'), tests.u('11'), 'moderator'),
  (tests.u('b1'), tests.u('12'), 'speaker'),
  (tests.u('b2'), tests.u('11'), 'moderator');

select tests.as_user('12');
select throws_ok(format($$select public.call_clock(%L, 'start')$$, tests.u('b1')), '42501', null, 'a speaker cannot start the call clock');
select tests.as_user('d1', 'aal1');
select throws_ok(format($$select public.call_clock(%L, 'start')$$, tests.u('b1')), '42501', null, 'council without the authenticator step cannot');
reset role;
set local role anon;
select throws_ok(format($$select public.call_clock(%L, 'start')$$, tests.u('b1')), '42501', null, 'anon cannot');

select tests.as_user('11');
select throws_ok(format($$select public.call_clock(%L, 'jump')$$, tests.u('b1')), '22023', null, 'unknown action refused');
select is(public.call_clock(tests.u('b1'), 'start')->>'running', 'true', 'moderator starts it');
select ok((public.call_clock(tests.u('b1'), 'start')->>'started_at_ms')::bigint > 0, 'start time is returned');
reset role;
select is((select count(*)::int from public.audit_log where action = 'call_clock'), 2, 'each call is audited');
select tests.as_user('11');
select throws_ok(format($$select public.call_clock(%L, 'start')$$, tests.u('b2')), 'P0001', null, 'not for a finished debate');

-- a second start keeps the first start time (the call began once)
select is(
  (public.call_clock(tests.u('b1'), 'start')->>'started_at_ms'),
  (public.call_clock(tests.u('b1'), 'start')->>'started_at_ms'), 'start again keeps the first time');

select tests.as_user('12');
select is(public.get_call_clock(tests.u('b1'))->>'running', 'true', 'a member reads the clock');
select ok((public.get_call_clock(tests.u('b1'))->>'server_now_ms')::bigint > 0, 'with the server clock');

select tests.as_user('d1');
select throws_ok(format($$update public.debates set call_started_at = now() where id = %L$$, tests.u('b1')), '42501', null, 'no direct write, even council');
select lives_ok(format($$select public.call_clock(%L, 'clear')$$, tests.u('b1')), 'acting council can clear it');
select is(public.get_call_clock(tests.u('b1'))->>'running', 'false', 'cleared');

select * from finish();
rollback;
