-- T-052 pgTAP: debate list filters, seats left, roster display, mentor visibility. Fake data only.
begin;
select no_plan();

create schema tests;
grant usage on schema tests to public;
create function tests.u(t text) returns uuid language sql immutable as
  $$ select ('00000000-0000-0000-0000-0000000000' || t)::uuid $$;
create function tests.as_user(t text) returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', tests.u(t), 'role', 'authenticated', 'aal', 'aal1')::text, true);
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
from unnest(array['11','12','c1','c2','d1']) as x;
insert into public.profiles (id, role, status, display_name, grade) values
  (tests.u('11'), 'student', 'active', 'Student Eleven', 9),
  (tests.u('12'), 'student', 'active', 'Student Twelve', 9),
  (tests.u('d1'), 'student', 'pending', 'Pending One', 9),
  (tests.u('c1'), 'mentor', 'active', 'Mentor One', null),
  (tests.u('c2'), 'mentor', 'active', 'Mentor Two', null);
insert into public.motions (id, text, status) values (tests.u('a1'), 'This house approves fake motions', 'approved');
insert into public.debates (id, motion_id, starts_at, status) values
  (tests.u('b1'), tests.u('a1'), now() + interval '3 days', 'scheduled'),
  (tests.u('b2'), tests.u('a1'), now() + interval '1 day', 'open'),
  (tests.u('b3'), tests.u('a1'), now(), 'live'),
  (tests.u('b4'), tests.u('a1'), now() - interval '3 days', 'finished'),
  (tests.u('b5'), tests.u('a1'), now() - interval '9 days', 'cancelled');
insert into public.debate_roles (debate_id, user_id, role, side, position) values
  (tests.u('b2'), tests.u('11'), 'speaker', 'prop', 1),
  (tests.u('b2'), tests.u('12'), 'speaker', 'opp', 1),
  (tests.u('b2'), tests.u('c1'), 'judge', null, null);

select tests.as_user('11');
select is((select count(*)::int from public.list_debates('upcoming')), 2, 'two upcoming');
select is((select id from public.list_debates('upcoming') limit 1), tests.u('b2'), 'soonest first');
select is((select speaker_seats_left from public.list_debates('upcoming') where id = tests.u('b2')), 4, 'seats left counts speakers');
select is((select speaker_seats_left from public.list_debates('upcoming') where id = tests.u('b1')), 6, 'empty debate has 6 seats');
select is((select count(*)::int from public.list_debates('live')), 1, 'one live');
select is((select id from public.list_debates('past') limit 1), tests.u('b4'), 'past is newest first');
select is((select count(*)::int from public.list_debates('past')), 2, 'finished and cancelled are past');
select throws_ok($$select * from public.list_debates('everything')$$, '22023', null, 'unknown filter refused');

select is((select count(*)::int from public.debate_roster(tests.u('b2'))), 3, 'roster has three people');
select is((select display_name from public.debate_roster(tests.u('b2')) where role = 'judge'), 'Mentor One', 'roster shows display names');
select is((select count(*)::int from information_schema.columns where table_schema = 'public'
  and table_name = 'debates' and column_name = 'meet_link' and has_column_privilege('authenticated', 'public.debates', 'meet_link', 'select')), 0,
  'the meet link is still not readable from the table');

-- mentors see only debates they are on
select tests.as_user('c1');
select is((select count(*)::int from public.list_debates('upcoming')), 1, 'a mentor sees only the debate they judge');
select is((select count(*)::int from public.debate_roster(tests.u('b2'))), 3, 'rostered mentor sees the roster');
select tests.as_user('c2');
select is((select count(*)::int from public.list_debates('upcoming')), 0, 'other mentor sees none');
select is((select count(*)::int from public.debate_roster(tests.u('b2'))), 0, 'other mentor sees no roster');

-- not active, or not signed in
select tests.as_user('d1');
select throws_ok($$select * from public.list_debates('upcoming')$$, '42501', null, 'pending user refused');
select throws_ok(format($$select * from public.debate_roster(%L)$$, tests.u('b2')), '42501', null, 'pending user cannot see a roster');
reset role;
set local role anon;
select throws_ok($$select * from public.list_debates('upcoming')$$, '42501', null, 'anon cannot call list_debates');

-- my sign-up
reset role;
insert into public.signups (debate_id, user_id, kind, preferred_side, status) values (tests.u('b1'), tests.u('11'), 'speaker', 'prop', 'requested');
select tests.as_user('11');
select is((select kind from public.my_signup(tests.u('b1'))), 'speaker', 'own sign-up visible');
select tests.as_user('12');
select is((select count(*)::int from public.my_signup(tests.u('b1'))), 0, 'someone else''s sign-up is not returned');

select * from finish();
rollback;
