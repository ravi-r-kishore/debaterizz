-- T-070 pgTAP: judge scoring. 1-5 per criterion mapped to 40/40/20; written feedback required;
-- a winner pick; several judges averaged; hidden from everyone but judges and council until the
-- result is published. Fake data only.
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
delete from public.families;
delete from public.profiles;
delete from auth.users;

-- 31, 32 speakers (prop 1, opp 1); 33 watcher; 41, 42 judges; 43 mentor not on roster; 51 council
insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at)
select tests.u(x), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', x || '@example.invalid', now()
from unnest(array['31','32','33','41','42','43','51']) as x;
insert into public.profiles (id, role, status, display_name, grade)
select tests.u(x), case when x in ('41','42','43') then 'mentor' when x = '51' then 'council' else 'student' end::public.user_role,
  'active', 'Person ' || x, case when x in ('41','42','43','51') then null else 10 end
from unnest(array['31','32','33','41','42','43','51']) as x;
insert into public.motions (id, text, status) values (tests.u('a1'), 'This house approves fake motions', 'approved');
insert into public.debates (id, motion_id, starts_at, status) values (tests.u('b1'), tests.u('a1'), now(), 'live');
insert into public.debate_roles (debate_id, user_id, role, side, position) values
  (tests.u('b1'), tests.u('31'), 'speaker', 'prop', 1),
  (tests.u('b1'), tests.u('32'), 'speaker', 'opp', 1),
  (tests.u('b1'), tests.u('33'), 'audience', null, null),
  (tests.u('b1'), tests.u('41'), 'judge', null, null),
  (tests.u('b1'), tests.u('42'), 'judge', null, null);

-- who may score
select tests.as_user('33');
select throws_ok(format($$select public.judge_submit_score(%L, %L, 3, 3, 3, 'ok')$$, tests.u('b1'), tests.u('31')), '42501', null, 'a watcher cannot score');
select tests.as_user('43');
select throws_ok(format($$select public.judge_submit_score(%L, %L, 3, 3, 3, 'ok')$$, tests.u('b1'), tests.u('31')), '42501', null, 'a mentor not on this debate cannot score');
select tests.as_user('31');
select throws_ok(format($$select public.judge_submit_score(%L, %L, 5, 5, 5, 'great')$$, tests.u('b1'), tests.u('31')), '42501', null, 'a speaker cannot score');
reset role;
set local role anon;
select throws_ok(format($$select public.judge_submit_score(%L, %L, 3, 3, 3, 'ok')$$, tests.u('b1'), tests.u('31')), '42501', null, 'anon cannot score');

-- input rules
select tests.as_user('41');
select throws_ok(format($$select public.judge_submit_score(%L, %L, 0, 3, 3, 'ok')$$, tests.u('b1'), tests.u('31')), 'P0001', null, 'a rating of 0 is refused');
select throws_ok(format($$select public.judge_submit_score(%L, %L, 3, 6, 3, 'ok')$$, tests.u('b1'), tests.u('31')), 'P0001', null, 'a rating of 6 is refused');
select throws_ok(format($$select public.judge_submit_score(%L, %L, 3, 3, 3, '')$$, tests.u('b1'), tests.u('31')), 'P0001', null, 'feedback is required');
select throws_ok(format($$select public.judge_submit_score(%L, %L, 3, 3, 3, '   ')$$, tests.u('b1'), tests.u('31')), 'P0001', null, 'blank feedback is refused');
select throws_ok(format($$select public.judge_submit_score(%L, %L, 3, 3, 3, %L)$$, tests.u('b1'), tests.u('31'), repeat('x', 2001)), 'P0001', null, 'feedback over 2000 characters is refused');
select throws_ok(format($$select public.judge_submit_score(%L, %L, 3, 3, 3, 'ok')$$, tests.u('b1'), tests.u('33')), 'P0001', null, 'only speakers can be scored');
select throws_ok(format($$select public.judge_submit_score(%L, %L, 3, 3, 3, 'ok')$$, tests.u('b1'), tests.u('41')), 'P0001', null, 'a judge cannot score themselves');

-- the mapping: 5/5/5 is 40/40/20, 3/4/2 is 24/32/8
select lives_ok(format($$select public.judge_submit_score(%L, %L, 5, 5, 5, 'Excellent structure')$$, tests.u('b1'), tests.u('31')), 'judge 41 scores speaker 31');
select is((select style || '/' || content || '/' || strategy from public.scores where judge_id = tests.u('41') and speaker_id = tests.u('31')), '40/40/20', '5 5 5 maps to 40/40/20');
select lives_ok(format($$select public.judge_submit_score(%L, %L, 3, 4, 2, 'Needs clearer rebuttal')$$, tests.u('b1'), tests.u('32')), 'judge 41 scores speaker 32');
select is((select style || '/' || content || '/' || strategy from public.scores where judge_id = tests.u('41') and speaker_id = tests.u('32')), '24/32/8', '3 4 2 maps to 24/32/8');
select lives_ok(format($$select public.judge_submit_score(%L, %L, 1, 1, 1, 'Redo')$$, tests.u('b1'), tests.u('32')), 'a judge can change their own score before publishing');
select is((select style from public.scores where judge_id = tests.u('41') and speaker_id = tests.u('32')), 8::smallint, 'and the points follow');
select lives_ok(format($$select public.judge_submit_score(%L, %L, 3, 4, 2, 'Needs clearer rebuttal')$$, tests.u('b1'), tests.u('32')), 'set back to 3 4 2');

-- direct writes are closed
select throws_ok(format($$insert into public.scores (debate_id, judge_id, speaker_id, style, content, strategy, feedback) values (%L, %L, %L, 40, 40, 20, 'x')$$, tests.u('b1'), tests.u('41'), tests.u('31')), '42501', null, 'a direct insert is refused');
select throws_ok(format($$update public.scores set style = 40 where judge_id = %L$$, tests.u('41')), '42501', null, 'a direct update is refused');

-- winner pick
select throws_ok(format($$select public.judge_pick_winner(%L, null)$$, tests.u('b1')), 'P0001', null, 'a winner is required');
select lives_ok(format($$select public.judge_pick_winner(%L, 'prop')$$, tests.u('b1')), 'judge 41 picks prop');
select lives_ok(format($$select public.judge_pick_winner(%L, 'opp')$$, tests.u('b1')), 'and may change the pick');
select tests.as_user('33');
select throws_ok(format($$select public.judge_pick_winner(%L, 'prop')$$, tests.u('b1')), '42501', null, 'a watcher cannot pick');

-- judge 42 scores, with a different view
select tests.as_user('42');
select lives_ok(format($$select public.judge_submit_score(%L, %L, 4, 4, 4, 'Strong')$$, tests.u('b1'), tests.u('31')), 'judge 42 scores speaker 31');
select lives_ok(format($$select public.judge_pick_winner(%L, 'prop')$$, tests.u('b1')), 'judge 42 picks prop');
select is((select count(*)::int from public.scores), 1, 'a judge sees only their own scores');
select is(jsonb_array_length(public.judge_my_ballot(tests.u('b1'))->'scores'), 1, 'my ballot lists my scores');
select is(public.judge_my_ballot(tests.u('b1'))->>'winner', 'prop', 'and my pick');

-- hiding
select tests.as_user('31');
select is((select count(*)::int from public.scores), 0, 'a speaker sees no scores before publishing');
select throws_ok(format($$select public.debate_score_summary(%L)$$, tests.u('b1')), '42501', null, 'a speaker cannot read the summary');
select tests.as_user('33');
select throws_ok(format($$select public.judge_my_ballot(%L)$$, tests.u('b1')), '42501', null, 'a watcher cannot open a ballot');
select tests.as_user('41');
select throws_ok(format($$select public.debate_score_summary(%L)$$, tests.u('b1')), '42501', null, 'a judge cannot read the combined summary');

-- averaging, for council
select tests.as_user('51');
select is((select count(*)::int from public.scores), 3, 'council sees all scores');
select is((public.debate_score_summary(tests.u('b1'))->'speakers'->0->>'judges')::int, 2, 'speaker 31 has two judges');
select is((select (e->>'total')::numeric from jsonb_array_elements(public.debate_score_summary(tests.u('b1'))->'speakers') e
  where e->>'speaker_id' = tests.u('31')::text), 90::numeric, 'average of 100 and 80 is 90');
select is(public.debate_score_summary(tests.u('b1'))->>'prop_picks', '1', 'one judge picked prop');
select is(public.debate_score_summary(tests.u('b1'))->'winner', 'null'::jsonb, 'a tie gives no winner');
select tests.as_user('41');
select lives_ok(format($$select public.judge_pick_winner(%L, 'prop')$$, tests.u('b1')), 'judge 41 switches to prop');
select tests.as_user('51');
select is(public.debate_score_summary(tests.u('b1'))->>'winner', 'prop', 'the majority picks the winner');

-- after the result is published a speaker sees only their own
reset role;
insert into public.results (debate_id, winner_side, recap_md, published_at) values (tests.u('b1'), 'prop', 'A recap.', now() - interval '1 minute');
select tests.as_user('31');
select is((select count(*)::int from public.scores), 2, 'after publishing a speaker sees their own two scores');
select is((select count(*)::int from public.scores where speaker_id <> tests.u('31')), 0, 'and no other speaker');
select tests.as_user('41');
select throws_ok(format($$select public.judge_submit_score(%L, %L, 1, 1, 1, 'late')$$, tests.u('b1'), tests.u('31')), 'P0001', null, 'no changes after publishing');
select throws_ok(format($$select public.judge_pick_winner(%L, 'opp')$$, tests.u('b1')), 'P0001', null, 'no pick changes after publishing');

select * from finish();
rollback;
