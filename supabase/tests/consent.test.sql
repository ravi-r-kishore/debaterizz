-- T-024 pgTAP: consent records. No account consent means a pending child; saving it activates;
-- revoking deactivates and ends sessions; only the child's own parent can do either.
begin;
select no_plan();

create schema tests;
grant usage on schema tests to public;
create function tests.u(t text) returns uuid language sql immutable as
  $$ select ('00000000-0000-0000-0000-0000000000' || t)::uuid $$;
create function tests.as_user(t text) returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', tests.u(t), 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', tests.u(t)::text, true);
  execute 'set local role authenticated';
end $$;
create function tests.as_anon() returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
  execute 'set local role anon';
end $$;
grant execute on all functions in schema tests to public;

delete from public.debates;
delete from public.dossiers;
delete from public.motions;
delete from public.consents;
delete from public.families;
delete from public.profiles;
delete from auth.users;

insert into auth.users (id, instance_id, aud, role)
select tests.u(x), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated'
from unnest(array['b1','b2','c1','c2']) as x;
insert into public.profiles (id, role, status, display_name) values
  (tests.u('b1'), 'parent', 'pending', 'Parent One'),
  (tests.u('b2'), 'parent', 'pending', 'Parent Two'),
  (tests.u('c1'), 'student', 'pending', 'Kid One'),
  (tests.u('c2'), 'student', 'pending', 'Kid Two');
insert into public.families (parent_id, child_id) values
  (tests.u('b1'), tests.u('c1')), (tests.u('b2'), tests.u('c2'));

-- a fresh child has no consent and is pending
select is((select status::text from public.profiles where id = tests.u('c1')), 'pending', 'child starts pending');
select is((select count(*)::int from public.consents where child_id = tests.u('c1')), 0, 'no consent record yet');

-- anon, the wrong parent and the child are refused
select tests.as_anon();
select throws_ok($$select public.save_consent(tests.u('c1'), 'v0', '{"account":true,"chat":false,"leaderboard":false,"photo":false,"email_reminders":false}')$$,
  '42501', null, 'anon cannot save consent');
select tests.as_user('b2');
select throws_ok($$select public.save_consent(tests.u('c1'), 'v0', '{"account":true,"chat":false,"leaderboard":false,"photo":false,"email_reminders":false}')$$,
  '42501', null, 'another family''s parent cannot save consent');
select tests.as_user('c1');
select throws_ok($$select public.save_consent(tests.u('c1'), 'v0', '{"account":true,"chat":true,"leaderboard":true,"photo":true,"email_reminders":true}')$$,
  '42501', null, 'the child cannot consent for themselves');

-- the parent: bad input first
select tests.as_user('b1');
select is(public.save_consent(tests.u('c1'), 'v0', '{"account":false,"chat":false,"leaderboard":false,"photo":false,"email_reminders":false}'),
  'account_required', 'without the account switch nothing is saved');
select is(public.save_consent(tests.u('c1'), 'v0', '{"account":true,"chat":true}'),
  'invalid_scope', 'a scope missing a purpose is refused');
select is(public.save_consent(tests.u('c1'), 'v0', '{"account":true,"chat":"yes","leaderboard":false,"photo":false,"email_reminders":false}'),
  'invalid_scope', 'a non-boolean purpose is refused');
select is(public.save_consent(tests.u('c1'), 'v0', '{"account":true,"chat":false,"leaderboard":false,"photo":false,"email_reminders":false,"extra":true}'),
  'invalid_scope', 'an unknown purpose is refused');
select is(public.save_consent(tests.u('c1'), '', '{"account":true,"chat":false,"leaderboard":false,"photo":false,"email_reminders":false}'),
  'invalid_scope', 'a blank wording version is refused');
reset role;
select is((select status::text from public.profiles where id = tests.u('c1')), 'pending', 'refused calls left the child pending');
select is((select count(*)::int from public.consents where child_id = tests.u('c1')), 0, 'refused calls saved nothing');

-- the parent saves account consent only: child active, optional purposes still off
select tests.as_user('b1');
select is(public.save_consent(tests.u('c1'), 'v0', '{"account":true,"chat":false,"leaderboard":false,"photo":false,"email_reminders":false}'),
  'ok', 'parent saves account consent');
reset role;
select is((select status::text from public.profiles where id = tests.u('c1')), 'active', 'child is active after account consent');
select is((select count(*)::int from public.consents where child_id = tests.u('c1') and revoked_at is null), 1, 'one live consent record');
select is((select version from public.consents where child_id = tests.u('c1') and revoked_at is null), 'v0', 'wording version is stored');
select is((select parent_id from public.consents where child_id = tests.u('c1') and revoked_at is null), tests.u('b1'), 'parent id is stored');
select ok((select given_at from public.consents where child_id = tests.u('c1') and revoked_at is null) is not null, 'time is stored');
select is((select (consent_scope ->> 'chat')::boolean from public.families where child_id = tests.u('c1')), false, 'chat stays off');
select is((select (consent_scope ->> 'photo')::boolean from public.families where child_id = tests.u('c1')), false, 'photo stays off');
select is((select (consent_scope ->> 'leaderboard')::boolean from public.families where child_id = tests.u('c1')), false, 'leaderboard stays off');
select is((select consent_version from public.families where child_id = tests.u('c1')), 'v0', 'family row carries the version');
select ok((select consented_at is not null and revoked_at is null from public.families where child_id = tests.u('c1')), 'family row shows consent in force');

-- a change of switches keeps history: old record revoked, new one live
select tests.as_user('b1');
select is(public.save_consent(tests.u('c1'), 'v1', '{"account":true,"chat":true,"leaderboard":false,"photo":false,"email_reminders":true}'),
  'ok', 'parent changes switches');
reset role;
select is((select count(*)::int from public.consents where child_id = tests.u('c1')), 2, 'history is kept');
select is((select count(*)::int from public.consents where child_id = tests.u('c1') and revoked_at is null), 1, 'only the newest record is live');
select is((select (consent_scope ->> 'chat')::boolean from public.families where child_id = tests.u('c1')), true, 'chat is now on');
select is((select (consent_scope ->> 'email_reminders')::boolean from public.families where child_id = tests.u('c1')), true, 'reminders are now on');

-- the child, another parent and anon cannot revoke
insert into auth.sessions (id, user_id) values (gen_random_uuid(), tests.u('c1'));
select tests.as_user('c1');
select throws_ok($$select public.revoke_consent(tests.u('c1'))$$, '42501', null, 'child cannot revoke');
select tests.as_user('b2');
select throws_ok($$select public.revoke_consent(tests.u('c1'))$$, '42501', null, 'other parent cannot revoke');
select tests.as_anon();
select throws_ok($$select public.revoke_consent(tests.u('c1'))$$, '42501', null, 'anon cannot revoke');

-- revoke: child deactivated at once, sessions ended, chat access gone
select tests.as_user('c1');
select ok(public.me_active(), 'child can act while consent stands');
select ok(public.has_chat_consent(), 'child has chat consent while it stands');
select tests.as_user('b1');
select is(public.revoke_consent(tests.u('c1')), 'ok', 'parent revokes');
reset role;
select is((select status::text from public.profiles where id = tests.u('c1')), 'pending', 'child is deactivated');
select is((select count(*)::int from public.consents where child_id = tests.u('c1') and revoked_at is null), 0, 'no live consent record');
select ok((select revoked_at is not null from public.families where child_id = tests.u('c1')), 'family row shows revoked');
select is((select count(*)::int from auth.sessions where user_id = tests.u('c1')), 0, 'child sessions are ended');
select tests.as_user('c1');
select ok(not public.me_active(), 'the next request from the child is treated as inactive');
select ok(not public.has_chat_consent(), 'chat consent is gone');

-- consent can be given again later
select tests.as_user('b1');
select is(public.save_consent(tests.u('c1'), 'v1', '{"account":true,"chat":false,"leaderboard":false,"photo":false,"email_reminders":false}'),
  'ok', 'parent can consent again');
reset role;
select is((select status::text from public.profiles where id = tests.u('c1')), 'active', 'child is active again');
select ok((select revoked_at is null from public.families where child_id = tests.u('c1')), 'family row shows consent in force again');

-- other family untouched
select is((select status::text from public.profiles where id = tests.u('c2')), 'pending', 'other child unaffected');

select * from finish();
rollback;
