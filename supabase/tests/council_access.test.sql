-- T-046a pgTAP: council access. The flag is set only by the operator, only with the parent's
-- "council service" consent; the area needs the authenticator app (aal2); the area is read-only
-- until the first-login steps are done; practice items never appear in the live queue.
begin;
select no_plan();

create schema tests;
grant usage on schema tests to public;
create function tests.u(t text) returns uuid language sql immutable as
  $$ select ('00000000-0000-0000-0000-0000000000' || t)::uuid $$;
create function tests.as_user(t text, aal text default 'aal2') returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', tests.u(t), 'role', 'authenticated', 'aal', aal)::text, true);
  perform set_config('request.jwt.claim.sub', tests.u(t)::text, true);
  execute 'set local role authenticated';
end $$;
grant execute on all functions in schema tests to public;

delete from public.results;
delete from public.debates;
delete from public.dossiers;
delete from public.motions;
delete from public.resources;
delete from public.blog_posts;
delete from public.consents;
delete from public.families;
delete from public.profiles;
delete from auth.users;

-- a1 operator, d1 council (onboarded), e1 student with council consent, e2 student without,
-- e3 student whose parent has not answered, b1 parent of e1 e2 e3, m1 mentor
insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at)
select tests.u(x), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', x || '@example.invalid', now()
from unnest(array['a1','d1','d2','e1','e2','e3','b1','f1']) as x;
insert into public.profiles (id, role, status, display_name, grade) values
  (tests.u('a1'), 'operator', 'active', 'Operator', null),
  (tests.u('d1'), 'council', 'active', 'Council One', 11),
  (tests.u('d2'), 'council', 'active', 'Council Two', 12),
  (tests.u('e1'), 'student', 'active', 'Student One', 11),
  (tests.u('e2'), 'student', 'active', 'Student Two', 11),
  (tests.u('e3'), 'student', 'active', 'Student Three', 11),
  (tests.u('b1'), 'parent', 'active', 'Parent', null),
  (tests.u('f1'), 'mentor', 'active', 'Mentor', null);
insert into public.families (parent_id, child_id, consent_version, consent_scope, consented_at) values
  (tests.u('b1'), tests.u('e1'), 'v0', '{"photo": false, "chat": false, "leaderboard": false, "council": true}', now()),
  (tests.u('b1'), tests.u('e2'), 'v0', '{"photo": false, "chat": false, "leaderboard": false, "council": false}', now()),
  (tests.u('b1'), tests.u('e3'), 'v0', '{"photo": false, "chat": false, "leaderboard": false}', now()),
  (tests.u('b1'), tests.u('d1'), 'v0', '{"photo": false, "chat": false, "leaderboard": false, "council": true}', now());
insert into public.council_onboarding (profile_id, conduct_at, handbook_at, quiz_at, pledge_at)
  values (tests.u('d1'), now(), now(), now(), now());

-- consent scope: the sixth key is optional, any other key is refused
select ok(public.consent_scope_ok('{"account":true,"chat":false,"leaderboard":false,"photo":false,"email_reminders":false}'), 'five keys still fine');
select ok(public.consent_scope_ok('{"account":true,"chat":false,"leaderboard":false,"photo":false,"email_reminders":false,"council":true}'), 'council key allowed');
select ok(not public.consent_scope_ok('{"account":true,"chat":false,"leaderboard":false,"photo":false,"email_reminders":false,"council":"yes"}'), 'council must be a boolean');
select ok(not public.consent_scope_ok('{"account":true,"chat":false,"leaderboard":false,"photo":false,"email_reminders":false,"admin":true}'), 'an unknown sixth key is refused');

-- who can set the flag
select tests.as_user('d1');
select throws_ok(format($$select public.set_council_member(%L, true)$$, tests.u('e1')), '42501', null, 'council cannot make council');
select tests.as_user('e1');
select throws_ok(format($$select public.set_council_member(%L, true)$$, tests.u('e1')), '42501', null, 'a student cannot make themselves council');
select tests.as_user('a1', 'aal1');
select throws_ok(format($$select public.set_council_member(%L, true)$$, tests.u('e1')), '42501', null, 'the operator needs the authenticator app');
select tests.as_user('a1');
select throws_ok(format($$select public.set_council_member(%L, true)$$, tests.u('e2')), '42501', null, 'refused when the parent said no');
select throws_ok(format($$select public.set_council_member(%L, true)$$, tests.u('e3')), '42501', null, 'refused when the parent has not answered');
select throws_ok(format($$select public.set_council_member(%L, true)$$, tests.u('b1')), '22023', null, 'a parent cannot be council');
select lives_ok(format($$select public.set_council_member(%L, true)$$, tests.u('e1')), 'the operator makes e1 council with consent');
select lives_ok(format($$select public.set_council_member(%L, true)$$, tests.u('f1')), 'an adult mentor can be council without a parent');
reset role;
select is((select role::text from public.profiles where id = tests.u('e1')), 'council', 'e1 is council');
select is((select count(*)::int from public.audit_log where action = 'set_council'), 2, 'both changes are audited');

-- the parent withdraws consent: the flag drops
select tests.as_user('b1');
select lives_ok(format($$select public.save_consent(%L, 'v1', '{"account":true,"chat":false,"leaderboard":false,"photo":false,"email_reminders":false,"council":false}')$$, tests.u('e1')), 'parent turns council off');
reset role;
select is((select role::text from public.profiles where id = tests.u('e1')), 'student', 'the child is a student again');
update public.profiles set role = 'council' where id = tests.u('e1');
select tests.as_user('b1');
select lives_ok(format($$select public.revoke_consent(%L)$$, tests.u('e1')), 'parent revokes everything');
reset role;
select is((select role::text from public.profiles where id = tests.u('e1')), 'student', 'revoking consent also removes the flag');

-- access: authenticator app and first-login steps
select tests.as_user('d1', 'aal1');
select is((select (public.council_access() ->> 'area')::boolean), false, 'no council area without the authenticator app');
select throws_ok($$select * from public.review_queue(null, null)$$, '42501', null, 'queue refused at aal1');
select tests.as_user('d1');
select is((select (public.council_access() ->> 'area')::boolean), true, 'council area with the authenticator app');
select is((select (public.council_access() ->> 'can_act')::boolean), true, 'onboarded council can act');
select tests.as_user('d2');
select is((select (public.council_access() ->> 'area')::boolean), true, 'new council member sees the area');
select is((select (public.council_access() ->> 'can_act')::boolean), false, 'but cannot act yet (read-only)');
select lives_ok($$select * from public.review_queue(null, null)$$, 'can still read the queue');
select tests.as_user('e2');
select is((select (public.council_access() ->> 'area')::boolean), false, 'a student has no council area');
select throws_ok($$select public.council_onboarding_step('quiz')$$, '42501', null, 'a student cannot tick a council step');
select tests.as_user('d2', 'aal1');
select throws_ok($$select public.council_onboarding_step('quiz')$$, '42501', null, 'steps need the authenticator app');
select tests.as_user('d2');
select throws_ok($$select public.council_onboarding_step('banana')$$, '22023', null, 'unknown step refused');
select lives_ok($$select public.council_onboarding_step('conduct')$$, 'conduct step');
select lives_ok($$select public.council_onboarding_step('handbook')$$, 'handbook step');
select lives_ok($$select public.council_onboarding_step('quiz')$$, 'quiz step');
select is((select (public.council_access() ->> 'can_act')::boolean), false, 'still read-only until the pledge');
select lives_ok($$select public.council_onboarding_step('pledge')$$, 'pledge step');
select is((select (public.council_access() ->> 'can_act')::boolean), true, 'all four steps done: can act');

-- read-only really means no decisions
reset role;
insert into public.motions (id, text, status, submitted_by) values
  ('00000000-0000-0000-0000-00000000a001', 'This house would ban homework', 'draft', tests.u('e2'));
select tests.as_user('e2');
select public.submit_for_review('motion', '00000000-0000-0000-0000-00000000a001');
reset role;
delete from public.council_onboarding where profile_id = tests.u('d2');
select tests.as_user('d2');
select throws_ok(format($$select public.review_claim(%L)$$, (select id from public.review_items limit 1)), '42501', null, 'not onboarded: cannot claim');
select throws_ok(format($$select public.review_decide(%L, 'approve', null)$$, (select id from public.review_items limit 1)), '42501', null, 'not onboarded: cannot decide');
select tests.as_user('d1', 'aal1');
select throws_ok(format($$select public.review_decide(%L, 'approve', null)$$, (select id from public.review_items limit 1)), '42501', null, 'aal1: cannot decide');
select tests.as_user('a1');
select lives_ok(format($$select public.review_claim(%L)$$, (select id from public.review_items limit 1)), 'the operator needs no first-login steps');

-- practice queue
select tests.as_user('d2');
select is((select count(*)::int from public.list_practice_items()), 5, 'five practice items');
select is((select count(distinct kind)::int from public.list_practice_items()), 5, 'one of each kind');
select is((select count(*)::int from public.review_queue(null, null)), 1, 'practice items are not in the live queue');
reset role;
select is((select count(*)::int from public.review_items where item_id in (select id from public.practice_items)), 0, 'practice ids never reach review_items');
select tests.as_user('e2');
select throws_ok($$select * from public.list_practice_items()$$, '42501', null, 'students cannot read practice items');
select throws_ok($$select * from public.practice_items$$, '42501', null, 'the table is not readable directly');

select * from finish();
rollback;
