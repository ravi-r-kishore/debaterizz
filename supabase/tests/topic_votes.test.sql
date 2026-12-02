-- T-044 pgTAP: topic voting and per-topic Agree/Disagree poll.
-- One vote per student per topic; only approved topics; only students; counts are aggregate;
-- the "after" poll vote needs a "before" vote first.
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
create function tests.m(t text) returns uuid language sql security definer as
  $$ select id from public.motions where text = t $$;
grant execute on all functions in schema tests to public;

delete from public.topic_votes;
delete from public.review_items;
delete from public.results;
delete from public.debates;
delete from public.dossiers;
delete from public.motions;
delete from public.consents;
delete from public.families;
delete from public.profiles;
delete from auth.users;

insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at)
select tests.u(x), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', x || '@example.invalid', now()
from unnest(array['d1','e1','e2','e3','a1']) as x;
insert into public.profiles (id, role, status, display_name, grade) values
  (tests.u('d1'), 'council', 'active', 'Council One', 11),
  (tests.u('e1'), 'student', 'active', 'Student One', 9),
  (tests.u('e2'), 'student', 'active', 'Student Two', 9),
  (tests.u('e3'), 'student', 'active', 'Student Three', 9),
  (tests.u('a1'), 'mentor', 'active', 'Mentor One', null);
insert into public.motions (text, status) values
  ('This house would approve topic A', 'approved'),
  ('This house would hold draft topic B', 'draft');

select tests.as_user('e1');
select lives_ok($$select public.cast_topic_vote(tests.m('This house would approve topic A'))$$, 'a student can vote for an approved topic');
select lives_ok($$select public.cast_topic_vote(tests.m('This house would approve topic A'))$$, 'voting twice is harmless (no second row)');
select is((select count(*)::int from public.topic_votes where user_id = tests.u('e1')), 1, 'still one vote per student per topic');
select throws_ok($$insert into public.topic_votes (motion_id, user_id) values (tests.m('This house would approve topic A'), tests.u('e1'))$$,
  '23505', null, 'a duplicate row is rejected by the database');
select throws_ok($$select public.cast_topic_vote(tests.m('This house would hold draft topic B'))$$, '22023', null, 'a topic that is not approved cannot be voted on');
select throws_ok($$insert into public.topic_votes (motion_id, user_id) values (tests.m('This house would hold draft topic B'), tests.u('e1'))$$,
  '23514', null, 'direct insert on an unapproved topic is refused too');
select throws_ok($$insert into public.topic_votes (motion_id, user_id) values (tests.m('This house would approve topic A'), tests.u('e2'))$$,
  '42501', null, 'cannot vote in someone else''s name');

select tests.as_user('e2');
select lives_ok($$select public.cast_topic_vote(tests.m('This house would approve topic A'))$$, 'a second student votes');
select is((select votes from public.topic_vote_counts() where motion_id = tests.m('This house would approve topic A')), 2::bigint, 'counts are aggregate and visible to students');
select is((select count(*)::int from public.topic_votes), 1, 'a student sees only their own vote rows');
select lives_ok($$select public.withdraw_topic_vote(tests.m('This house would approve topic A'))$$, 'a vote can be withdrawn');
select is((select votes from public.topic_vote_counts() where motion_id = tests.m('This house would approve topic A')), 1::bigint, 'count drops after withdrawing');

select tests.as_user('a1');
select throws_ok($$select public.cast_topic_vote(tests.m('This house would approve topic A'))$$, '42501', null, 'a mentor cannot vote');

reset role;
select set_config('request.jwt.claims', '', true);
select set_config('request.jwt.claim.sub', '', true);
set local role anon;
select throws_ok($$select public.topic_vote_counts()$$, '42501', null, 'signed-out visitors cannot read counts');
reset role;

-- per-topic poll
select tests.as_user('e1');
select throws_ok($$select public.cast_topic_poll(tests.m('This house would approve topic A'), 'after', 'prop')$$, '22023', null, 'the after vote needs a before vote first');
select lives_ok($$select public.cast_topic_poll(tests.m('This house would approve topic A'), 'before', 'prop')$$, 'before vote works');
select throws_ok($$select public.cast_topic_poll(tests.m('This house would approve topic A'), 'before', 'opp')$$, '23505', null, 'a second before vote is rejected');
select lives_ok($$select public.cast_topic_poll(tests.m('This house would approve topic A'), 'after', 'opp')$$, 'after vote works once before is in');
select throws_ok($$select public.cast_topic_poll(tests.m('This house would approve topic A'), 'after', 'opp')$$, '23505', null, 'a second after vote is rejected');
select throws_ok($$select public.cast_topic_poll(tests.m('This house would hold draft topic B'), 'before', 'prop')$$, '22023', null, 'poll only on approved topics');
select throws_ok($$insert into public.topic_polls (motion_id, user_id, phase, vote) values (tests.m('This house would approve topic A'), tests.u('e1'), 'before', 'opp')$$,
  '42501', null, 'no direct writes to the poll table');
select is((select count(*)::int from public.topic_polls), 2, 'a student sees only their own poll rows');

select tests.as_user('e2');
select lives_ok($$select public.cast_topic_poll(tests.m('This house would approve topic A'), 'before', 'prop')$$, 'second student votes before');
select is((select (select before_prop from public.topic_poll_summary(tests.m('This house would approve topic A')))), null::bigint,
  'counts stay hidden until 3 students have voted');
select tests.as_user('e3');
select lives_ok($$select public.cast_topic_poll(tests.m('This house would approve topic A'), 'before', 'opp')$$, 'third student votes before');
select is((select before_prop from public.topic_poll_summary(tests.m('This house would approve topic A'))), 2::bigint, 'before: 2 agree');
select is((select before_opp from public.topic_poll_summary(tests.m('This house would approve topic A'))), 1::bigint, 'before: 1 disagree');
select is((select after_prop from public.topic_poll_summary(tests.m('This house would approve topic A'))), null::bigint, 'after counts hidden below 3');
select is((select my_before::text from public.topic_poll_summary(tests.m('This house would approve topic A'))), 'opp', 'your own before vote is returned to you');

select * from finish();
rollback;
