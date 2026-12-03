-- T-065 pgTAP: audience poll before and after a debate. One vote per phase per person; roster only;
-- "after" only once the speeches are done and only after a "before" vote; counts hidden below 3 votes;
-- the shift is withheld until the moderator (or acting council) closes voting; the live channel is
-- readable by the roster only and writable by no client. Fake data only.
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

-- 11 moderator; 21-24 audience; 13 outsider
insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at)
select tests.u(x), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', x || '@example.invalid', now()
from unnest(array['11','21','22','23','24','13']) as x;
insert into public.profiles (id, role, status, display_name, grade)
select tests.u(x), 'student', 'active', 'Student ' || x, 9 from unnest(array['11','21','22','23','24','13']) as x;
insert into public.motions (id, text, status) values (tests.u('a1'), 'This house approves fake motions', 'approved');
insert into public.debates (id, motion_id, starts_at, status) values (tests.u('b1'), tests.u('a1'), now(), 'open');
insert into public.debate_roles (debate_id, user_id, role, side, position) values
  (tests.u('b1'), tests.u('11'), 'moderator', null, null),
  (tests.u('b1'), tests.u('21'), 'audience', null, null),
  (tests.u('b1'), tests.u('22'), 'audience', null, null),
  (tests.u('b1'), tests.u('23'), 'audience', null, null),
  (tests.u('b1'), tests.u('24'), 'audience', null, null);

-- before
select tests.as_user('13');
select throws_ok(format($$select public.debate_poll_cast(%L, 'before', 'prop')$$, tests.u('b1')), '42501', null, 'an outsider cannot vote');
reset role;
set local role anon;
select throws_ok(format($$select public.debate_poll_cast(%L, 'before', 'prop')$$, tests.u('b1')), '42501', null, 'anon cannot vote');
select tests.as_user('21');
select lives_ok(format($$select public.debate_poll_cast(%L, 'before', 'prop')$$, tests.u('b1')), 'a watcher votes before');
select throws_ok(format($$select public.debate_poll_cast(%L, 'before', 'opp')$$, tests.u('b1')), 'P0001', null, 'one vote each');
select throws_ok(format($$select public.debate_poll_cast(%L, 'after', 'opp')$$, tests.u('b1')), 'P0001', null, 'after is not open yet');
select tests.as_user('22');
select lives_ok(format($$select public.debate_poll_cast(%L, 'before', 'prop')$$, tests.u('b1')), '22 votes');
select is((public.debate_poll_summary(tests.u('b1'))->'before'), 'null'::jsonb, 'two votes are not shown (under 3)');
select tests.as_user('23');
select lives_ok(format($$select public.debate_poll_cast(%L, 'before', 'opp')$$, tests.u('b1')), '23 votes');
select is((public.debate_poll_summary(tests.u('b1'))->'before'->>'prop')::int, 2, 'three votes show the counts');
select is(public.debate_poll_summary(tests.u('b1'))->>'mine_before', 'opp', 'and my own vote');
select is(public.debate_poll_summary(tests.u('b1'))->'shift', 'null'::jsonb, 'no shift yet');

-- direct writes go through the same rules
select throws_ok(format($$insert into public.polls (debate_id, phase, user_id, vote) values (%L, 'after', %L, 'opp')$$, tests.u('b1'), tests.u('23')), '42501', null, 'a direct vote is refused: voting goes through the function');

-- the debate ends
reset role;
update public.debates set status = 'finished', timer_state = 'finished' where id = tests.u('b1');
select tests.as_user('24');
select throws_ok(format($$select public.debate_poll_cast(%L, 'after', 'opp')$$, tests.u('b1')), 'P0001', null, 'after needs a before vote');
select tests.as_user('21');
select lives_ok(format($$select public.debate_poll_cast(%L, 'after', 'opp')$$, tests.u('b1')), '21 moves to opp');
select tests.as_user('22');
select lives_ok(format($$select public.debate_poll_cast(%L, 'after', 'opp')$$, tests.u('b1')), '22 moves to opp');
select tests.as_user('23');
select lives_ok(format($$select public.debate_poll_cast(%L, 'after', 'opp')$$, tests.u('b1')), '23 stays opp');
select is((public.debate_poll_summary(tests.u('b1'))->'after'->>'opp')::int, 3, 'live after counts show');
select is(public.debate_poll_summary(tests.u('b1'))->'shift', 'null'::jsonb, 'but the shift is withheld while voting is open');

-- closing
select throws_ok(format($$select public.debate_poll_close(%L)$$, tests.u('b1')), '42501', null, 'a watcher cannot close voting');
select tests.as_user('11');
select lives_ok(format($$select public.debate_poll_close(%L)$$, tests.u('b1')), 'the moderator closes voting');
select is((public.debate_poll_summary(tests.u('b1'))->'shift'->>'to_opp')::int, 2, 'the shift is now shown: two moved to opp');
select is((public.debate_poll_summary(tests.u('b1'))->>'closed')::boolean, true, 'and it says closed');
select tests.as_user('24');
select throws_ok(format($$select public.debate_poll_cast(%L, 'before', 'prop')$$, tests.u('b1')), 'P0001', null, 'no votes after closing');
select throws_ok(format($$insert into public.polls (debate_id, phase, user_id, vote) values (%L, 'before', %L, 'opp')$$, tests.u('b1'), tests.u('24')), '42501', null, 'and a direct insert is refused');

-- channel
select is(public.poll_topic_ok('debate:' || tests.u('b1') || ':poll'), true, 'a rostered watcher may listen');
select tests.as_user('13');
select is(public.poll_topic_ok('debate:' || tests.u('b1') || ':poll'), false, 'an outsider may not');
select throws_ok(format($$select public.debate_poll_summary(%L)$$, tests.u('b1')), '42501', null, 'nor read the summary');
reset role;
select is((select count(*)::int from pg_policies where schemaname = 'realtime' and tablename = 'messages'
  and cmd in ('INSERT', 'ALL', 'UPDATE', 'DELETE')), 0, 'still no client write policy on realtime.messages');
select is((select count(*)::int from pg_policies where schemaname = 'realtime' and tablename = 'messages' and policyname = 'poll_listen'), 1, 'listen policy exists');

select * from finish();
rollback;
