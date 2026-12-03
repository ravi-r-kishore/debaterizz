-- T-051 pgTAP: sign-up and roster. No double roles, cap of 8 active roles, who may assign.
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

-- d1 council; s1..s9 students (ids 11..19); c1, c2, c3 mentors
insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at)
select tests.u(x), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', x || '@example.invalid', now()
from unnest(array['d1','11','12','13','14','15','16','17','18','19','c1','c2','c3']) as x;
insert into public.profiles (id, role, status, display_name, grade)
select tests.u(x), 'student', 'active', 'Student ' || x, 9 from unnest(array['11','12','13','14','15','16','17','18','19']) as x;
insert into public.profiles (id, role, status, display_name, grade) values
  (tests.u('d1'), 'council', 'active', 'Council One', 11),
  (tests.u('c1'), 'mentor', 'active', 'Mentor One', null),
  (tests.u('c2'), 'mentor', 'active', 'Mentor Two', null),
  (tests.u('c3'), 'mentor', 'active', 'Mentor Three', null);
insert into public.motions (id, text, status) values (tests.u('a1'), 'This house approves fake motions', 'approved');
insert into public.debates (id, motion_id, starts_at, judges_needed, status) values
  (tests.u('b1'), tests.u('a1'), now() + interval '3 days', 2, 'scheduled'),
  (tests.u('b2'), tests.u('a1'), now() - interval '3 days', 2, 'finished'),
  (tests.u('b3'), tests.u('a1'), now() + interval '4 days', 2, 'cancelled');

-- applying
select tests.as_user('11');
select lives_ok(format($$select public.apply_to_debate(%L, 'speaker', 'prop')$$, tests.u('b1')), 'student applies as speaker with a side');
select lives_ok(format($$select public.apply_to_debate(%L, 'speaker', 'opp')$$, tests.u('b1')), 'applying again changes the side');
select is((select preferred_side::text from public.signups where user_id = tests.u('11')), 'opp', 'side updated');
select is((select count(*)::int from public.signups where user_id = tests.u('11')), 1, 'still one sign-up');
select throws_ok(format($$select public.apply_to_debate(%L, 'judge', null)$$, tests.u('b1')), '42501', null, 'a student cannot apply as judge');
select throws_ok(format($$select public.apply_to_debate(%L, 'speaker', 'prop')$$, tests.u('b2')), 'P0001', null, 'not for a finished debate');
select throws_ok(format($$select public.apply_to_debate(%L, 'speaker', 'prop')$$, tests.u('b3')), 'P0001', null, 'not for a cancelled debate');
select throws_ok(format($$select public.apply_to_debate(%L, 'watcher', 'prop')$$, tests.u('b1')), '22023', null, 'a watcher has no side');
select tests.as_user('c1');
select lives_ok(format($$select public.apply_to_debate(%L, 'judge', null)$$, tests.u('b1')), 'mentor applies as judge');
select throws_ok(format($$select public.apply_to_debate(%L, 'speaker', 'prop')$$, tests.u('b1')), '42501', null, 'a mentor cannot apply as speaker');

-- everyone else applies (as postgres to save time, through the same function)
select tests.as_user('12'); select public.apply_to_debate(tests.u('b1'), 'speaker', 'prop');
select tests.as_user('13'); select public.apply_to_debate(tests.u('b1'), 'speaker', 'prop');
select tests.as_user('14'); select public.apply_to_debate(tests.u('b1'), 'speaker', 'prop');
select tests.as_user('15'); select public.apply_to_debate(tests.u('b1'), 'speaker', 'opp');
select tests.as_user('16'); select public.apply_to_debate(tests.u('b1'), 'speaker', 'opp');
select tests.as_user('17'); select public.apply_to_debate(tests.u('b1'), 'speaker', 'opp');
select tests.as_user('18'); select public.apply_to_debate(tests.u('b1'), 'speaker', null);
select tests.as_user('19'); select public.apply_to_debate(tests.u('b1'), 'watcher', null);
select tests.as_user('c2'); select public.apply_to_debate(tests.u('b1'), 'judge', null);
select tests.as_user('c3'); select public.apply_to_debate(tests.u('b1'), 'judge', null);

-- assigning: who may
select tests.as_user('11');
select throws_ok(format($$select public.assign_role(%L, %L, 'speaker', 'prop', 1)$$, tests.u('b1'), tests.u('11')), '42501', null, 'a student cannot assign');
select tests.as_user('d1', 'aal1');
select throws_ok(format($$select public.assign_role(%L, %L, 'speaker', 'prop', 1)$$, tests.u('b1'), tests.u('11')), '42501', null, 'council without the authenticator step cannot assign');

select tests.as_user('d1');
select lives_ok(format($$select public.assign_role(%L, %L, 'speaker', 'opp', 1)$$, tests.u('b1'), tests.u('11')), 'council assigns Opp 1');
select is((select status::text from public.signups where user_id = tests.u('11')), 'confirmed', 'sign-up becomes confirmed');
select throws_ok(format($$select public.assign_role(%L, %L, 'moderator', null, null)$$, tests.u('b1'), tests.u('11')), 'P0001', null, 'no double roles');
select throws_ok(format($$select public.assign_role(%L, %L, 'speaker', 'opp', 1)$$, tests.u('b1'), tests.u('15')), 'P0001', null, 'a seat is taken once');
select throws_ok(format($$select public.assign_role(%L, %L, 'speaker', 'prop', 4)$$, tests.u('b1'), tests.u('12')), '22023', null, 'position is 1 to 3');
select throws_ok(format($$select public.assign_role(%L, %L, 'speaker', null, 1)$$, tests.u('b1'), tests.u('12')), '22023', null, 'a speaker needs a side');
select throws_ok(format($$select public.assign_role(%L, %L, 'speaker', 'prop', 1)$$, tests.u('b1'), tests.u('19')), 'P0001', null, 'a watcher sign-up is not a speaker sign-up');
select throws_ok(format($$select public.assign_role(%L, %L, 'speaker', 'prop', 1)$$, tests.u('b1'), tests.u('c1')), '22023', null, 'a mentor cannot be a speaker');
select throws_ok(format($$select public.assign_role(%L, %L, 'captain', 'prop', 1)$$, tests.u('b1'), tests.u('12')), '22023', null, 'unknown role');
select throws_ok(format($$select public.assign_role(%L, %L, 'speaker', 'prop', 1)$$, tests.u('b2'), tests.u('12')), 'P0001', null, 'not for a finished debate');

select lives_ok(format($$select public.assign_role(%L, %L, 'speaker', 'prop', 1)$$, tests.u('b1'), tests.u('12')), 'Prop 1');
select lives_ok(format($$select public.assign_role(%L, %L, 'speaker', 'prop', 2)$$, tests.u('b1'), tests.u('13')), 'Prop 2');
select lives_ok(format($$select public.assign_role(%L, %L, 'speaker', 'prop', 3)$$, tests.u('b1'), tests.u('14')), 'Prop 3');
select lives_ok(format($$select public.assign_role(%L, %L, 'speaker', 'opp', 2)$$, tests.u('b1'), tests.u('15')), 'Opp 2');
select lives_ok(format($$select public.assign_role(%L, %L, 'speaker', 'opp', 3)$$, tests.u('b1'), tests.u('16')), 'Opp 3');
select is((select count(*)::int from public.debate_roles where debate_id = tests.u('b1') and role = 'speaker'), 6, 'six speakers');
select throws_ok(format($$select public.assign_role(%L, %L, 'speaker', 'opp', 3)$$, tests.u('b1'), tests.u('17')), 'P0001', null, 'a seventh speaker is refused (seat taken)');
select lives_ok(format($$select public.assign_role(%L, %L, 'moderator', null, null)$$, tests.u('b1'), tests.u('17')), 'moderator 1');
select lives_ok(format($$select public.assign_role(%L, %L, 'moderator', null, null)$$, tests.u('b1'), tests.u('18')), 'moderator 2');
select is((select count(*)::int from public.debate_roles where debate_id = tests.u('b1') and role in ('speaker', 'moderator')), 8, 'eight active roles');
select throws_ok(format($$select public.assign_role(%L, %L, 'moderator', null, null)$$, tests.u('b1'), tests.u('19')), 'P0001', null, 'a third moderator breaks the cap of 8');

-- judges: up to judges_needed, mentors or council
select lives_ok(format($$select public.assign_role(%L, %L, 'judge', null, null)$$, tests.u('b1'), tests.u('c1')), 'judge 1');
select lives_ok(format($$select public.assign_role(%L, %L, 'judge', null, null)$$, tests.u('b1'), tests.u('c2')), 'judge 2');
select throws_ok(format($$select public.assign_role(%L, %L, 'judge', null, null)$$, tests.u('b1'), tests.u('c3')), 'P0001', null, 'no more judges than the debate asked for');
select throws_ok(format($$select public.assign_role(%L, %L, 'judge', null, null)$$, tests.u('b1'), tests.u('19')), '22023', null, 'a student cannot judge');

-- the database itself refuses a double role even for a direct insert
reset role;
select throws_ok(format($$insert into public.debate_roles (debate_id, user_id, role) values (%L, %L, 'moderator')$$, tests.u('b1'), tests.u('12')),
  '23505', null, 'unique person per debate at table level');

-- unassign
select tests.as_user('d1');
select lives_ok(format($$select public.unassign_role(%L, %L)$$, tests.u('b1'), tests.u('18')), 'unassign');
select is((select status::text from public.signups where user_id = tests.u('18')), 'requested', 'sign-up goes back to requested');
select lives_ok(format($$select public.assign_role(%L, %L, 'moderator', null, null)$$, tests.u('b1'), tests.u('19')), 'the freed seat can be used');

-- withdrawing
select tests.as_user('16');
select lives_ok(format($$select public.withdraw_signup(%L)$$, tests.u('b1')), 'a rostered speaker withdraws');
reset role;
select is((select count(*)::int from public.debate_roles where debate_id = tests.u('b1') and user_id = tests.u('16')), 0, 'withdrawing frees the seat');
select is((select status::text from public.signups where user_id = tests.u('16') and debate_id = tests.u('b1')), 'withdrawn', 'status withdrawn');
select is((select count(*)::int from public.audit_log where action in ('role_assign', 'role_unassign')), 13, 'assignments and removals are audited');

select * from finish();
rollback;
