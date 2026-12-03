-- T-063 pgTAP: POI and open-floor queue. POI only from the other team, only in open time of a
-- substantive speech; only the speaker being asked accepts or declines; rate limits hold; no direct
-- table writes; only people on the roster (and council) read the queue. Fake data only.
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

-- 11 moderator; 21 Prop 1; 22 Prop 2; 31 Opp 1; 32 Opp 2; 41 watcher (rostered audience); 13 outsider
insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at)
select tests.u(x), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', x || '@example.invalid', now()
from unnest(array['d1','11','21','22','31','32','41','13']) as x;
insert into public.profiles (id, role, status, display_name, grade)
select tests.u(x), 'student', 'active', 'Student ' || x, 9 from unnest(array['11','21','22','31','32','41','13']) as x;
insert into public.profiles (id, role, status, display_name, grade) values (tests.u('d1'), 'council', 'active', 'Council One', 11);
insert into public.motions (id, text, status) values (tests.u('a1'), 'This house approves fake motions', 'approved');
insert into public.debates (id, motion_id, starts_at, status) values
  (tests.u('b1'), tests.u('a1'), now(), 'live'),
  (tests.u('b2'), tests.u('a1'), now() - interval '3 days', 'finished');
insert into public.debate_roles (debate_id, user_id, role, side, position) values
  (tests.u('b1'), tests.u('11'), 'moderator', null, null),
  (tests.u('b1'), tests.u('21'), 'speaker', 'prop', 1),
  (tests.u('b1'), tests.u('22'), 'speaker', 'prop', 2),
  (tests.u('b1'), tests.u('31'), 'speaker', 'opp', 1),
  (tests.u('b1'), tests.u('32'), 'speaker', 'opp', 2),
  (tests.u('b1'), tests.u('41'), 'audience', null, null);

-- Prop 1 is speaking, 2 minutes in (open time for the standard preset: 1:00 to 4:00)
update public.debates set timer_state = 'running', timer_speaker_position = 0, timer_elapsed_ms = 0,
  timer_started_at = clock_timestamp() - interval '2 minutes' where id = tests.u('b1');

-- who may ask
select tests.as_user('13');
select throws_ok(format($$select public.poi_request(%L, 'poi')$$, tests.u('b1')), '42501', null, 'an outsider cannot ask');
select tests.as_user('41');
select throws_ok(format($$select public.poi_request(%L, 'poi')$$, tests.u('b1')), '42501', null, 'a watcher cannot ask for a POI');
select tests.as_user('22');
select throws_ok(format($$select public.poi_request(%L, 'poi')$$, tests.u('b1')), 'P0001', null, 'a speaker cannot ask their own team mate');
reset role;
set local role anon;
select throws_ok(format($$select public.poi_request(%L, 'poi')$$, tests.u('b1')), '42501', null, 'anon cannot ask');

-- asking
select tests.as_user('31');
select throws_ok(format($$select public.poi_request(%L, 'sing')$$, tests.u('b1')), '22023', null, 'unknown kind refused');
select throws_ok(format($$select public.poi_request(%L, 'floor')$$, tests.u('b1')), 'P0001', null, 'open floor not before the speeches end');
select is(public.poi_request(tests.u('b1'), 'poi')->>'status', 'waiting', 'opposition asks the Prop 1 speaker');
select is((select to_id from public.poi_queue where from_id = tests.u('31')), tests.u('21'), 'it is addressed to the current speaker');
select throws_ok(format($$select public.poi_request(%L, 'poi')$$, tests.u('b1')), 'P0001', null, 'one open request at a time');

-- rate limit: after it is closed a new one needs the minimum gap
select tests.as_user('21');
select is(public.poi_respond((select id from public.poi_queue limit 1), 'decline')->>'status', 'declined', 'the speaker declines');
select tests.as_user('31');
select throws_ok(format($$select public.poi_request(%L, 'poi')$$, tests.u('b1')), 'P0001', null, 'asking again at once is too soon');
reset role;
update public.poi_queue set at = at - interval '1 minute';
select tests.as_user('31');
select lives_ok(format($$select public.poi_request(%L, 'poi')$$, tests.u('b1')), 'after the gap it works');

-- only the addressed speaker answers
select tests.as_user('22');
select throws_ok(format($$select public.poi_respond(%L, 'accept')$$, (select id from public.poi_queue where status = 'waiting')), '42501', null, 'a team mate cannot accept');
select tests.as_user('31');
select throws_ok(format($$select public.poi_respond(%L, 'accept')$$, (select id from public.poi_queue where status = 'waiting')), '42501', null, 'the asker cannot accept their own');
select tests.as_user('11');
select throws_ok(format($$select public.poi_respond(%L, 'accept')$$, (select id from public.poi_queue where status = 'waiting')), '42501', null, 'the moderator cannot accept a POI for the speaker');
select tests.as_user('21');
select throws_ok(format($$select public.poi_respond(%L, 'dance')$$, (select id from public.poi_queue where status = 'waiting')), '22023', null, 'unknown answer refused');
select is(public.poi_respond((select id from public.poi_queue where status = 'waiting'), 'accept')->>'status', 'accepted', 'the speaker accepts');
select throws_ok(format($$select public.poi_respond(%L, 'decline')$$, (select id from public.poi_queue where status = 'accepted')), 'P0001', null, 'a closed request cannot change');

-- withdraw: only the asker
reset role;
update public.poi_queue set at = at - interval '1 minute';
select tests.as_user('32');
select lives_ok(format($$select public.poi_request(%L, 'poi')$$, tests.u('b1')), 'another Opposition speaker asks');
select tests.as_user('31');
select throws_ok(format($$select public.poi_respond(%L, 'withdraw')$$, (select id from public.poi_queue where from_id = tests.u('32'))), '42501', null, 'only the asker withdraws');
select tests.as_user('32');
select is(public.poi_respond((select id from public.poi_queue where from_id = tests.u('32')), 'withdraw')->>'status', 'withdrawn', 'the asker withdraws');

-- timing: not in protected time, not in a reply
reset role;
update public.debates set timer_started_at = clock_timestamp() - interval '20 seconds' where id = tests.u('b1');
update public.poi_queue set at = at - interval '1 minute';
select tests.as_user('31');
select throws_ok(format($$select public.poi_request(%L, 'poi')$$, tests.u('b1')), 'P0001', null, 'no POI in the protected time at the start');
reset role;
update public.debates set timer_started_at = clock_timestamp() - interval '4 minutes 30 seconds' where id = tests.u('b1');
select tests.as_user('31');
select throws_ok(format($$select public.poi_request(%L, 'poi')$$, tests.u('b1')), 'P0001', null, 'no POI in the protected time at the end');
reset role;
update public.debates set timer_state = 'paused', timer_started_at = null, timer_elapsed_ms = 120000 where id = tests.u('b1');
select tests.as_user('31');
select throws_ok(format($$select public.poi_request(%L, 'poi')$$, tests.u('b1')), 'P0001', null, 'no POI while the timer is paused');
reset role;
update public.debates set timer_state = 'running', timer_speaker_position = 6, timer_elapsed_ms = 0, timer_started_at = clock_timestamp() - interval '1 minute' where id = tests.u('b1');
select tests.as_user('31');
select throws_ok(format($$select public.poi_request(%L, 'poi')$$, tests.u('b1')), 'P0001', null, 'no POI in a reply speech');

-- open floor after the speeches; the moderator runs it
reset role;
update public.debates set timer_state = 'finished', timer_speaker_position = 8, timer_started_at = null where id = tests.u('b1');
update public.poi_queue set at = at - interval '1 minute';
select tests.as_user('41');
select is(public.poi_request(tests.u('b1'), 'floor')->>'kind', 'floor', 'a watcher joins the open-floor queue');
select throws_ok(format($$select public.poi_respond(%L, 'accept')$$, (select id from public.poi_queue where kind = 'floor')), '42501', null, 'a watcher cannot call themselves');
select tests.as_user('11');
select is(public.poi_respond((select id from public.poi_queue where kind = 'floor'), 'offer')->>'status', 'offered', 'moderator offers the floor');
select is(public.poi_respond((select id from public.poi_queue where kind = 'floor'), 'accept')->>'status', 'accepted', 'and marks it taken');

-- reading
select tests.as_user('41');
select is((select jsonb_array_length(public.poi_list(tests.u('b1')))), 0, 'a watcher can read the (now empty) open queue');
select tests.as_user('13');
select throws_ok(format($$select public.poi_list(%L)$$, tests.u('b1')), '42501', null, 'an outsider cannot read it');
select is((select count(*)::int from public.poi_queue), 0, 'nor by selecting the table');

-- no direct writes
select tests.as_user('31');
select throws_ok(format($$insert into public.poi_queue (debate_id, from_id, to_id) values (%L, %L, %L)$$, tests.u('b1'), tests.u('31'), tests.u('21')), '42501', null, 'no direct insert');
select throws_ok($$update public.poi_queue set status = 'accepted'$$, '42501', null, 'no direct update');

-- finished debates are closed
select tests.as_user('41');
select throws_ok(format($$select public.poi_request(%L, 'floor')$$, tests.u('b2')), '42501', null, 'not for a debate the caller is not on');

-- channel: only the roster may listen
select is(public.poi_topic_ok('debate:' || tests.u('b1') || ':poi'), true, 'a rostered watcher may listen');
select tests.as_user('13');
select is(public.poi_topic_ok('debate:' || tests.u('b1') || ':poi'), false, 'an outsider may not');
select is(public.poi_topic_ok('debate:xyz:poi'), false, 'bad topic is false');
reset role;
select is((select count(*)::int from pg_policies where schemaname = 'realtime' and tablename = 'messages'
  and cmd in ('INSERT', 'ALL', 'UPDATE', 'DELETE')), 0, 'still no client write policy on realtime.messages');
select is((select count(*)::int from pg_policies where schemaname = 'realtime' and tablename = 'messages' and policyname = 'poi_listen'), 1, 'listen policy exists');

select * from finish();
rollback;
