-- T-082 pgTAP: nightly job. Catches up missed XP and badges, snapshots streaks, safe to run twice. Fake data only.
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
from unnest(array['31','33','41']) as x;
insert into public.profiles (id, role, status, display_name, grade)
select tests.u(x), case when x = '41' then 'mentor' else 'student' end::public.user_role, 'active', 'Person ' || x,
  case when x = '41' then null else 10 end
from unnest(array['31','33','41']) as x;
insert into public.motions (id, text, status) values (tests.u('a1'), 'This house approves fake motions', 'approved');
insert into public.debates (id, motion_id, starts_at, status) values (tests.u('b1'), tests.u('a1'), now(), 'finished');
insert into public.debate_roles (debate_id, user_id, role, side, position) values
  (tests.u('b1'), tests.u('31'), 'speaker', 'prop', 1),
  (tests.u('b1'), tests.u('33'), 'speaker', 'opp', 1),
  (tests.u('b1'), tests.u('41'), 'judge', null, null);
insert into public.scores (debate_id, judge_id, speaker_id, style, content, strategy, feedback) values
  (tests.u('b1'), tests.u('41'), tests.u('31'), 30, 30, 15, 'a'),
  (tests.u('b1'), tests.u('41'), tests.u('33'), 24, 24, 12, 'a');
insert into public.results (debate_id, winner_side, recap_md, published_at) values (tests.u('b1'), 'prop', 'Fine.', now());

-- simulate a missed run: the awards are gone
delete from public.user_badges;
delete from public.xp_events;
select is((select count(*)::int from public.user_badges), 0, 'setup: no badges');

select is((public.nightly_run(now()) ->> 'results_checked')::int, 1, 'job checks the one published result');
select is((select count(*)::int from public.user_badges where badge_id = 'weekly-champion' and user_id = tests.u('31')), 1, 'missed Weekly Champion is awarded');
select ok((select count(*)::int from public.xp_events) >= 2, 'missed XP is awarded');
select is((select weeks from public.streak_snapshots where user_id = tests.u('31')), 1, 'streak snapshot written for an active student');
select is((select count(*)::int from public.streak_snapshots where user_id = tests.u('41')), 0, 'no snapshot for a mentor');

-- idempotent
create temp table before_run as
  select (select count(*) from public.user_badges) b, (select count(*) from public.xp_events) x,
         (select count(*) from public.streak_snapshots) s;
select public.nightly_run(now());
select public.nightly_run(now());
select is((select count(*)::int from public.user_badges), (select b::int from before_run), 'second run adds no badges');
select is((select count(*)::int from public.xp_events), (select x::int from before_run), 'second run adds no XP');
select is((select count(*)::int from public.streak_snapshots), (select s::int from before_run), 'second run adds no snapshots');

-- rollover: a quiet week with no freeze ends the streak; a freeze bridges it
select is(public.streak_for(tests.u('31'), now() + interval '14 days'), 0, 'two quiet weeks later the streak is 0');
insert into public.streak_freezes (user_id, week_start) values (tests.u('31'), date_trunc('week', now() + interval '7 days')::date);
select is(public.streak_for(tests.u('31'), now() + interval '14 days'), 1, 'with a freeze on the week between, it carries over');
select is(public.streak_for(tests.u('31'), now() + interval '7 days'), 1, 'a quiet current week is not a loss');

-- nobody but the service role can run it
select tests.as_user('31');
select throws_ok($$select public.nightly_run(now())$$, '42501', null, 'a student cannot run the job');
select throws_ok($$select * from public.streak_snapshots$$, '42501', null, 'a student cannot read snapshots');
reset role;
set local role anon;
select throws_ok($$select public.nightly_run(now())$$, '42501', null, 'anon cannot run the job');
reset role;

select * from finish();
rollback;
