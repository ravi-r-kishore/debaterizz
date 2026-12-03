-- T-081 pgTAP: weekly streak with a one-tap exam-week freeze, and leaderboards with parent opt-in. Fake data only.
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
from unnest(array['31','32','33','51']) as x;
insert into public.profiles (id, role, status, display_name, grade)
select tests.u(x), case when x = '51' then 'council' else 'student' end::public.user_role, 'active', 'Person ' || x,
  case when x = '51' then null else 10 end
from unnest(array['31','32','33','51']) as x;
-- 31 and 32 are on the leaderboard (the parent's switch); 33 is not
insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at)
values (tests.u('71'), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '71@example.invalid', now());
insert into public.profiles (id, role, status, display_name) values (tests.u('71'), 'parent', 'active', 'Parent 71');
insert into public.families (parent_id, child_id, consent_scope)
select tests.u('71'), tests.u(x), case when x = '33' then '{"photo": false, "chat": false, "leaderboard": false}'::jsonb
  else '{"photo": false, "chat": false, "leaderboard": true}'::jsonb end
from unnest(array['31','32','33']) as x;

-- 31: active this week, last week and two weeks ago. 32: only three weeks ago. 33: this week only.
insert into public.xp_events (user_id, kind, points, at) values
  (tests.u('31'), 'speak', 20, date_trunc('week', now()) + interval '1 hour'),
  (tests.u('31'), 'watch', 5, date_trunc('week', now()) - interval '6 days'),
  (tests.u('31'), 'watch', 5, date_trunc('week', now()) - interval '13 days'),
  (tests.u('32'), 'speak', 50, date_trunc('week', now()) - interval '20 days'),
  (tests.u('33'), 'speak', 99, date_trunc('week', now()) + interval '1 hour');

select tests.as_user('31');
select is(public.my_streak(), 3, 'three busy weeks in a row is a streak of 3');
select tests.as_user('32');
select is(public.my_streak(), 0, 'no recent activity is a streak of 0, quietly');
select tests.as_user('33');
select is(public.my_streak(), 1, 'this week alone counts as 1');

-- freeze: one tap, once a week
select tests.as_user('32');
select lives_ok($$select public.set_exam_week_freeze()$$, 'a student can freeze this week');
select lives_ok($$select public.set_exam_week_freeze()$$, 'tapping again is harmless');
select is((select count(*)::int from public.streak_freezes where user_id = tests.u('32')), 1, 'only one freeze row for the week');
reset role;
insert into public.xp_events (user_id, kind, points, at) values
  (tests.u('32'), 'watch', 5, date_trunc('week', now()) - interval '6 days');
select tests.as_user('32');
select is(public.my_streak(), 1, 'a frozen week bridges to last week without adding to the count');
select tests.as_user('31');
select is((select count(*)::int from public.streak_freezes), 0, 'freezes are private');
select tests.as_user('51');
select throws_ok($$select public.set_exam_week_freeze()$$, '42501', null, 'only students can freeze');
reset role;
set local role anon;
select throws_ok($$select public.my_streak()$$, '42501', null, 'anon cannot read a streak');

-- leaderboards
select tests.as_user('31');
select is((select count(*)::int from public.leaderboard('global')), 2, 'global shows only students who are switched on');
select is((select name from public.leaderboard('global') order by xp desc limit 1), 'Person 32', 'ordered by XP');
select is((select count(*)::int from public.leaderboard('global') where name = 'Person 33'), 0, 'a child without the parent switch is absent');
select is((select count(*)::int from public.leaderboard('week')), 1, 'this week shows only people with XP this week');
select is((select xp from public.leaderboard('week')), 20::bigint, 'with this week''s points');
select throws_ok($$select * from public.leaderboard('school')$$, 'P0001', null, 'unknown boards are refused');
select tests.as_user('33');
select is((select count(*)::int from public.leaderboard('global')), 0, 'a child who is not on the board does not see it');
reset role;
set local role anon;
select throws_ok($$select * from public.leaderboard('global')$$, '42501', null, 'anon cannot read the board');

select * from finish();
rollback;
