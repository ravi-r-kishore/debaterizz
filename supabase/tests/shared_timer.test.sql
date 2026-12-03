-- T-061 pgTAP: the shared timer. Only a rostered moderator (or acting council) can control it; nobody
-- can write the timer columns directly; the private realtime channel is readable by signed-in
-- members only and writable by no client. Fake data only.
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

-- d1 council; 11 moderator; 12 speaker; 13 outsider student; c1 judge mentor; c2 outsider mentor
insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at)
select tests.u(x), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', x || '@example.invalid', now()
from unnest(array['d1','11','12','13','c1','c2']) as x;
insert into public.profiles (id, role, status, display_name, grade) values
  (tests.u('11'), 'student', 'active', 'Student Eleven', 11),
  (tests.u('12'), 'student', 'active', 'Student Twelve', 9),
  (tests.u('13'), 'student', 'active', 'Student Thirteen', 9),
  (tests.u('d1'), 'council', 'active', 'Council One', 11),
  (tests.u('c1'), 'mentor', 'active', 'Mentor One', null),
  (tests.u('c2'), 'mentor', 'active', 'Mentor Two', null);
insert into public.motions (id, text, status) values (tests.u('a1'), 'This house approves fake motions', 'approved');
insert into public.debates (id, motion_id, starts_at, status) values
  (tests.u('b1'), tests.u('a1'), now() + interval '3 days', 'scheduled'),
  (tests.u('b2'), tests.u('a1'), now() - interval '3 days', 'finished');
insert into public.debate_roles (debate_id, user_id, role, side, position) values
  (tests.u('b1'), tests.u('11'), 'moderator', null, null),
  (tests.u('b1'), tests.u('12'), 'speaker', 'prop', 1),
  (tests.u('b1'), tests.u('c1'), 'judge', null, null),
  (tests.u('b2'), tests.u('11'), 'moderator', null, null);

-- who may control
select tests.as_user('12');
select throws_ok(format($$select public.timer_control(%L, 'start')$$, tests.u('b1')), '42501', null, 'a speaker cannot start the timer');
select tests.as_user('c1');
select throws_ok(format($$select public.timer_control(%L, 'start')$$, tests.u('b1')), '42501', null, 'a judge cannot start the timer');
select tests.as_user('13');
select throws_ok(format($$select public.timer_control(%L, 'start')$$, tests.u('b1')), '42501', null, 'an outsider cannot start the timer');
select tests.as_user('d1', 'aal1');
select throws_ok(format($$select public.timer_control(%L, 'start')$$, tests.u('b1')), '42501', null, 'council without the authenticator step cannot');
reset role;
set local role anon;
select throws_ok(format($$select public.timer_control(%L, 'start')$$, tests.u('b1')), '42501', null, 'anon cannot');
select throws_ok(format($$select public.get_timer(%L)$$, tests.u('b1')), '42501', null, 'anon cannot read the timer');

-- state machine through the moderator
select tests.as_user('11');
select throws_ok(format($$select public.timer_control(%L, 'dance')$$, tests.u('b1')), '22023', null, 'unknown action refused');
select throws_ok(format($$select public.timer_control(%L, 'set_preset', 'long')$$, tests.u('b1')), '22023', null, 'unknown preset refused');
select is((public.get_timer(tests.u('b1'))->>'status'), 'idle', 'starts idle');
select is((public.get_timer(tests.u('b1'))->>'index')::int, 0, 'at speech 0');
select ok((public.get_timer(tests.u('b1'))->>'server_now_ms')::bigint > 0, 'reply carries the server clock');
select is(public.timer_control(tests.u('b1'), 'set_preset', 'short')->>'preset', 'short', 'preset can change while idle');
select is(public.timer_control(tests.u('b1'), 'start')->>'status', 'running', 'start runs');
select ok((public.get_timer(tests.u('b1'))->>'started_at_ms') is not null, 'started_at is set');
select throws_ok(format($$select public.timer_control(%L, 'set_preset', 'standard')$$, tests.u('b1')), 'P0001', null, 'no preset change once running');
select is(public.timer_control(tests.u('b1'), 'start')->>'status', 'running', 'a second start changes nothing');
select is(public.timer_control(tests.u('b1'), 'pause')->>'status', 'paused', 'pause');
select ok((public.get_timer(tests.u('b1'))->>'elapsed_ms')::int >= 0, 'elapsed is kept');
select is(public.timer_control(tests.u('b1'), 'resume')->>'status', 'running', 'resume');
select is(public.timer_control(tests.u('b1'), 'next')->>'index', '1', 'next speech');
select is(public.get_timer(tests.u('b1'))->>'status', 'idle', 'next speech is idle at zero');
select is(public.get_timer(tests.u('b1'))->>'elapsed_ms', '0', 'and at zero');
select is(public.timer_control(tests.u('b1'), 'reset')->>'status', 'idle', 'reset');
select is((select status::text from public.debates where id = tests.u('b1')), 'live', 'starting made the debate live');
do $$ begin for i in 1..7 loop perform public.timer_control(tests.u('b1'), 'next'); end loop; end $$;
select is(public.get_timer(tests.u('b1'))->>'status', 'finished', 'after the last speech it is finished');
select is(public.get_timer(tests.u('b1'))->>'index', '8', 'index 8 is finished');
select is(public.timer_control(tests.u('b1'), 'start')->>'status', 'finished', 'a finished timer does not restart');

-- finished debates are closed
select throws_ok(format($$select public.timer_control(%L, 'start')$$, tests.u('b2')), 'P0001', null, 'not for a finished debate');

-- acting council can control; unknown debate
select tests.as_user('d1');
select lives_ok(format($$select public.timer_control(%L, 'reset')$$, tests.u('b1')), 'acting council can control');
select throws_ok(format($$select public.timer_control(%L, 'start')$$, tests.u('ff')), 'P0002', null, 'unknown debate');

-- no direct writes to the timer, even by council
select throws_ok(format($$update public.debates set timer_state = 'running' where id = %L$$, tests.u('b1')), '42501', null, 'council cannot write timer_state directly');
select throws_ok(format($$update public.debates set timer_elapsed_ms = 5 where id = %L$$, tests.u('b1')), '42501', null, 'nor elapsed');
select lives_ok(format($$update public.debates set starts_at = starts_at where id = %L$$, tests.u('b1')), 'other updates are unaffected');

-- reading: any signed-in member who can see the debate; not a non-rostered mentor
select tests.as_user('13');
select is(public.get_timer(tests.u('b1'))->>'status', 'finished', 'a signed-in student can read the timer');
select tests.as_user('c2');
select throws_ok(format($$select public.get_timer(%L)$$, tests.u('b1')), '42501', null, 'a non-rostered mentor cannot');

-- realtime channel rules
select ok(public.timer_topic_ok('debate:' || tests.u('b1') || ':timer') is not null, 'topic check runs');
select tests.as_user('12');
select is(public.timer_topic_ok('debate:' || tests.u('b1') || ':timer'), true, 'member may listen on the timer channel');
select is(public.timer_topic_ok('debate:' || tests.u('b1') || ':chat'), false, 'not on another channel');
select is(public.timer_topic_ok('debate:not-a-uuid:timer'), false, 'bad topic is false, not an error');
select is(public.timer_topic_ok(null), false, 'null topic is false');
select tests.as_user('c2');
select is(public.timer_topic_ok('debate:' || tests.u('b1') || ':timer'), false, 'a non-rostered mentor may not listen');
reset role;
select is((select count(*)::int from pg_policies where schemaname = 'realtime' and tablename = 'messages'
  and cmd in ('INSERT', 'ALL', 'UPDATE', 'DELETE')), 0, 'no client write policy on realtime.messages');
select is((select count(*)::int from pg_policies where schemaname = 'realtime' and tablename = 'messages'
  and policyname = 'timer_listen'), 1, 'the listen policy exists');

-- audit: control actions are logged without anything personal
select ok((select count(*)::int from public.audit_log where action = 'timer_control') >= 3, 'control is audited');

select * from finish();
rollback;
