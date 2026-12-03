-- T-073 pgTAP: a speaker sees only their own scores and judge notes, and only after publishing. Fake data only.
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
delete from public.families;
delete from public.profiles;
delete from auth.users;

insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at)
select tests.u(x), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', x || '@example.invalid', now()
from unnest(array['31','32','35','41']) as x;
insert into public.profiles (id, role, status, display_name, grade)
select tests.u(x), case when x = '41' then 'mentor' else 'student' end::public.user_role, 'active', 'Person ' || x,
  case when x = '41' then null else 10 end
from unnest(array['31','32','35','41']) as x;
insert into public.motions (id, text, status) values (tests.u('a1'), 'This house approves fake motions', 'approved');
insert into public.debates (id, motion_id, starts_at, status) values (tests.u('b1'), tests.u('a1'), now(), 'finished');
insert into public.debate_roles (debate_id, user_id, role, side, position) values
  (tests.u('b1'), tests.u('31'), 'speaker', 'prop', 1),
  (tests.u('b1'), tests.u('32'), 'speaker', 'opp', 1),
  (tests.u('b1'), tests.u('41'), 'judge', null, null);
insert into public.scores (debate_id, judge_id, speaker_id, style, content, strategy, feedback) values
  (tests.u('b1'), tests.u('41'), tests.u('31'), 40, 40, 20, 'Note for 31'),
  (tests.u('b1'), tests.u('41'), tests.u('32'), 24, 24, 12, 'Note for 32');
insert into public.results (debate_id, winner_side, recap_md) values (tests.u('b1'), 'prop', 'Fine debate.');

select tests.as_user('31');
select is((select count(*)::int from public.scores), 0, 'before publishing a speaker sees no feedback');
reset role;
update public.results set published_at = now() where debate_id = tests.u('b1');

select tests.as_user('31');
select is((select count(*)::int from public.scores), 1, 'after publishing a speaker sees one row');
select is((select feedback from public.scores), 'Note for 31', 'and it is their own note');
select is((select count(*)::int from public.scores where feedback = 'Note for 32'), 0, 'another speaker''s note stays hidden');
select tests.as_user('32');
select is((select feedback from public.scores), 'Note for 32', 'the other speaker sees only theirs');
select tests.as_user('35');
select is((select count(*)::int from public.scores), 0, 'a student who did not speak sees none');
select tests.as_user('41');
select is((select count(*)::int from public.scores), 2, 'the judge sees their own ballots');
reset role;
set local role anon;
select throws_ok($$select count(*) from public.scores$$, '42501', null, 'anon cannot read scores');

select * from finish();
rollback;
