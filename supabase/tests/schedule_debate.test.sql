-- T-050 pgTAP: council schedules, edits and cancels a debate. Validation and who may do it.
-- Fake data only.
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
from unnest(array['d1','e1','c1']) as x;
insert into public.profiles (id, role, status, display_name, grade) values
  (tests.u('d1'), 'council', 'active', 'Council One', 11),
  (tests.u('e1'), 'student', 'active', 'Student One', 9),
  (tests.u('c1'), 'mentor', 'active', 'Mentor', null);
insert into public.motions (id, text, status) values
  (tests.u('a1'), 'This house approves fake motions', 'approved'),
  (tests.u('a2'), 'This house is still a draft', 'draft');

-- who may schedule
select tests.as_user('e1');
select throws_ok(format($$select public.schedule_debate(%L, 'standard', now() + interval '3 days', 3)$$, tests.u('a1')),
  '42501', null, 'a student cannot schedule');
select throws_ok($$insert into public.debates (starts_at) values (now() + interval '1 day')$$, '42501', null, 'a student cannot insert directly either');
select tests.as_user('c1');
select throws_ok(format($$select public.schedule_debate(%L, 'standard', now() + interval '3 days', 3)$$, tests.u('a1')),
  '42501', null, 'a mentor cannot schedule');
select tests.as_user('d1', 'aal1');
select throws_ok(format($$select public.schedule_debate(%L, 'standard', now() + interval '3 days', 3)$$, tests.u('a1')),
  '42501', null, 'council without the authenticator step cannot schedule');

-- validation
select tests.as_user('d1');
select throws_ok(format($$select public.schedule_debate(%L, 'standard', now() + interval '3 days', 3)$$, tests.u('a2')),
  'P0001', null, 'the motion must be approved');
select throws_ok($$select public.schedule_debate(gen_random_uuid(), 'standard', now() + interval '3 days', 3)$$,
  'P0001', null, 'the motion must exist');
select throws_ok(format($$select public.schedule_debate(%L, 'wsdc', now() + interval '3 days', 3)$$, tests.u('a1')),
  '22023', null, 'preset must be standard or short');
select throws_ok(format($$select public.schedule_debate(%L, 'standard', now() - interval '1 hour', 3)$$, tests.u('a1')),
  '22023', null, 'the time must be in the future');
select throws_ok(format($$select public.schedule_debate(%L, 'standard', now() + interval '400 days', 3)$$, tests.u('a1')),
  '22023', null, 'not more than a year ahead');
select throws_ok(format($$select public.schedule_debate(%L, 'standard', now() + interval '3 days', 0)$$, tests.u('a1')),
  '22023', null, 'at least one judge');
select throws_ok(format($$select public.schedule_debate(%L, 'standard', now() + interval '3 days', 9)$$, tests.u('a1')),
  '22023', null, 'at most five judges');
select throws_ok(format($$select public.schedule_debate(%L, 'standard', null, 3)$$, tests.u('a1')),
  '22023', null, 'a time is required');

-- schedule, edit, cancel
create temp table made (id uuid);
grant all on made to public;
select lives_ok(format($$insert into made select public.schedule_debate(%L, 'standard', now() + interval '3 days', 3)$$, tests.u('a1')),
  'council schedules a debate');
select is((select status::text from public.debates where id = (select id from made)), 'scheduled', 'it starts as scheduled');
select is((select judges_needed::int from public.debates where id = (select id from made)), 3, 'judges recorded');
reset role;
select is((select count(*)::int from public.audit_log where action = 'debate_schedule'), 1, 'audited');
select tests.as_user('d1');

select lives_ok(format($$select public.edit_debate(%L, %L, 'short', now() + interval '4 days', 2)$$, (select id from made), tests.u('a1')),
  'edit preset, time and judges');
select is((select preset from public.debates where id = (select id from made)), 'short', 'preset changed');
select throws_ok(format($$select public.edit_debate(%L, %L, 'standard', now() - interval '1 day', 2)$$, (select id from made), tests.u('a1')),
  '22023', null, 'edit is validated too');

select tests.as_user('e1');
select throws_ok(format($$select public.cancel_debate(%L)$$, (select id from made)), '42501', null, 'a student cannot cancel');
select throws_ok(format($$select public.edit_debate(%L, %L, 'short', now() + interval '4 days', 2)$$, (select id from made), tests.u('a1')),
  '42501', null, 'a student cannot edit');
select tests.as_user('d1');
select lives_ok(format($$select public.cancel_debate(%L)$$, (select id from made)), 'council cancels');
select is((select status::text from public.debates where id = (select id from made)), 'cancelled', 'status is cancelled');
select throws_ok(format($$select public.edit_debate(%L, %L, 'short', now() + interval '4 days', 2)$$, (select id from made), tests.u('a1')),
  'P0001', null, 'a cancelled debate cannot be edited');
select throws_ok(format($$select public.cancel_debate(%L)$$, (select id from made)), 'P0001', null, 'cancelling twice is refused');

-- a live or finished debate cannot be edited or cancelled
reset role;
insert into public.debates (id, starts_at, status) values (tests.u('b1'), now(), 'finished'), (tests.u('b2'), now(), 'live');
select tests.as_user('d1');
select throws_ok(format($$select public.cancel_debate(%L)$$, tests.u('b1')), 'P0001', null, 'finished cannot be cancelled');
select throws_ok(format($$select public.edit_debate(%L, %L, 'short', now() + interval '4 days', 2)$$, tests.u('b2'), tests.u('a1')),
  'P0001', null, 'live cannot be edited');

select * from finish();
rollback;
