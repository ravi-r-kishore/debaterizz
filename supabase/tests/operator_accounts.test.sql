-- T-093b pgTAP: Operator accounts. Lookup with a reason, lock and unlock, remove from a debate, remove account
-- (30 days), delete now, appeals notes, lost parent email, and the second-adult rule. Fake data only.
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

delete from public.staff_seats;
delete from public.families;
delete from public.debates;
delete from public.motions;
delete from public.profiles;
delete from auth.users;

insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at)
select tests.u(x), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', x || '@example.invalid', now()
from unnest(array['31','32','33','41','51','52','71','72']) as x;
insert into public.profiles (id, role, status, display_name, grade)
select tests.u(x),
  case when x in ('51','52') then 'operator' when x = '41' then 'council' when x in ('71','72') then 'parent'
       when x = '33' then 'mentor' else 'student' end::public.user_role,
  'active', 'Person ' || x, case when x in ('31','32') then 10 end
from unnest(array['31','32','33','41','51','52','71','72']) as x;
insert into public.staff_seats (profile_id, seat) values (tests.u('51'), 'operator'), (tests.u('52'), 'deputy');
insert into public.families (parent_id, child_id, consented_at) values (tests.u('71'), tests.u('31'), now()), (tests.u('72'), tests.u('32'), now());
insert into public.motions (id, text, status) values (tests.u('a1'), 'This house approves fake motions', 'approved');
insert into public.debates (id, motion_id, starts_at, status) values (tests.u('b1'), tests.u('a1'), now() + interval '3 days', 'scheduled');
insert into public.debate_roles (debate_id, user_id, role) values (tests.u('b1'), tests.u('31'), 'speaker');
insert into public.signups (debate_id, user_id) values (tests.u('b1'), tests.u('31'));

-- ---------- lookup needs a reason and a seat ----------
select tests.as_user('31');
select throws_ok($$select * from public.account_search('Person', 'checking a login problem')$$, '42501', null, 'student cannot search');
select tests.as_user('41');
select throws_ok($$select * from public.account_search('Person', 'checking a login problem')$$, '42501', null, 'council cannot search');
select tests.as_user('51', 'aal1');
select throws_ok($$select * from public.account_search('Person', 'checking a login problem')$$, '42501', null, 'no authenticator, no search');
select tests.as_user('51');
select throws_ok($$select * from public.account_search('Person 31', '')$$, 'P0001', null, 'no reason, no search');
select throws_ok($$select * from public.account_page(tests.u('31'), 'short')$$, 'P0001', null, 'a short reason is refused for the account page');
reset role;
select is((select count(*)::int from public.lookup_reasons), 0, 'refused lookups leave nothing behind');
select tests.as_user('51');
select is((select count(*)::int from public.account_search('Person 31', 'Parent wrote about a login problem')), 1, 'search by display name');
select is((select count(*)::int from public.account_search('72@example.invalid', 'Parent wrote about a login problem')), 1, 'search by exact parent email');
select is((select count(*)::int from public.account_search('%%', 'Parent wrote about a login problem')), 0, 'percent signs are escaped and match nothing');
select ok((select count(*) from public.lookup_log(50, 0)) >= 2, 'each search is written to the lookup log');
select ok((select (public.account_page(tests.u('31'), 'Parent wrote about a login problem'))->>'status') = 'active', 'account page shows status');
select ok(not ((public.account_page(tests.u('31'), 'Parent wrote about a login problem')) ? 'chat'), 'no chat history on the account page');

-- ---------- the operator cannot touch a child's password, consent or name ----------
-- row level security makes these updates touch nothing, so the check is that the data is unchanged
update public.families set consent_scope = '{"photo": true, "chat": true, "leaderboard": true}'::jsonb;
update public.profiles set display_name = 'Changed' where id = tests.u('31');
reset role;
select is((select count(*)::int from public.families where (consent_scope->>'photo')::boolean), 0, 'operator cannot change consent');
select is((select display_name from public.profiles where id = tests.u('31')), 'Person 31', 'operator cannot change a display name');
select tests.as_user('51');
select throws_ok($$update auth.users set encrypted_password = 'x'$$, '42501', null, 'operator cannot change a password');

-- ---------- lock and unlock ----------
select throws_ok($$select public.account_lock(tests.u('31'), '', null)$$, 'P0001', null, 'lock needs a reason');
select throws_ok($$select public.account_lock(tests.u('52'), 'trying to lock the deputy', null)$$, '22023', null, 'staff accounts cannot be locked this way');
select throws_ok($$select public.account_lock(tests.u('31'), 'Repeated rude chat messages', current_date - 1)$$, '22023', null, 'end date in the past is refused');
select lives_ok($$select public.account_lock(tests.u('31'), 'Repeated rude chat messages', current_date + 7)$$, 'lock a child with an end date');
select is((select status::text from public.profiles where id = tests.u('31')), 'suspended', 'status is suspended');
select throws_ok($$select public.account_lock(tests.u('31'), 'Locking again for no reason', null)$$, '22023', null, 'already locked is refused');
reset role;
select is((select count(*)::int from public.staff_mail_queue where to_user = tests.u('71') and template = 'account_locked'), 1, 'the parent is queued a notice');
select is((select count(*)::int from public.account_events where subject = tests.u('31') and kind = 'locked'), 1, 'history shows the lock');
select tests.as_user('51');
select throws_ok($$select public.account_unlock(tests.u('31'), '')$$, 'P0001', null, 'unlock needs a reason');
select lives_ok($$select public.account_unlock(tests.u('31'), 'Parent replied and the matter is settled')$$, 'unlock');
select is((select status::text from public.profiles where id = tests.u('31')), 'active', 'back to active');
select throws_ok($$select public.account_unlock(tests.u('31'), 'Unlocking an active account')$$, '22023', null, 'unlock of an active account is refused');
reset role;
select is((select count(*)::int from public.staff_mail_queue where to_user = tests.u('71') and template = 'account_unlocked'), 1, 'the parent is told of the unlock');
select tests.as_user('31');
select throws_ok($$select public.account_lock(tests.u('32'), 'a student trying to lock someone', null)$$, '42501', null, 'student cannot lock');

-- a lock with an end date ends by itself
select tests.as_user('51');
select lives_ok($$select public.account_lock(tests.u('33'), 'Concern about a mentor message', current_date + 1)$$, 'lock a mentor');
reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
set local role service_role;
select is((public.staff_maintenance(now() + interval '3 days'))->>'unlocked', '1', 'the nightly job unlocks an ended lock');
select is((select status::text from public.profiles where id = tests.u('33')), 'active', 'mentor is active again');

-- ---------- remove from a debate ----------
select tests.as_user('41');
select throws_ok($$select public.remove_from_debate(tests.u('b1'), tests.u('31'), 'council trying to remove someone')$$, '42501', null, 'council cannot remove from a debate');
select tests.as_user('51');
select throws_ok($$select public.remove_from_debate(tests.u('b1'), tests.u('31'), '')$$, 'P0001', null, 'removal from a debate needs a reason');
select lives_ok($$select public.remove_from_debate(tests.u('b1'), tests.u('31'), 'Asked to leave after a conduct breach')$$, 'removed');
reset role;
select is((select count(*)::int from public.debate_roles where user_id = tests.u('31')), 0, 'roles gone');
select is((select count(*)::int from public.signups where user_id = tests.u('31')), 0, 'signup gone');

-- ---------- second adult: remove account ----------
select tests.as_user('51');
select throws_ok($$select public.staff_request('remove_account', tests.u('31'), '', null, null)$$, 'P0001', null, 'a removal request needs a reason');
select throws_ok($$select public.staff_request('remove_account', tests.u('71'), 'Parent accounts are not removed here', null, null)$$, '22023', null, 'a parent account cannot be removed this way');
select throws_ok($$select public.staff_request('delete_now', tests.u('31'), 'Parent asked for deletion', null, null)$$, '22023', null, 'unknown kind refused');
select throws_ok($$select public.staff_request('delete_account', tests.u('31'), 'Wants it gone', null, null)$$, '22023', null, 'delete now needs a basis');
select lives_ok($$select public.staff_request('remove_account', tests.u('31'), 'Serious conduct breach after warnings', null, null)$$, 'request a removal');
select is((select count(*)::int from public.staff_pending()), 1, 'one request waits');
select is((select status::text from public.profiles where id = tests.u('31')), 'active', 'nothing happens before the second adult confirms');
select throws_ok($$select public.staff_confirm((select id from public.staff_pending() limit 1))$$, '42501', null, 'the same adult cannot confirm');
select tests.as_user('41');
select throws_ok($$select public.staff_confirm(1)$$, '42501', null, 'council cannot confirm');
select tests.as_user('52', 'aal1');
select throws_ok($$select public.staff_confirm((select id from public.staff_pending() limit 1))$$, '42501', null, 'the second adult needs the authenticator');
select tests.as_user('52');
select lives_ok($$select public.staff_confirm((select id from public.staff_pending() limit 1))$$, 'the second adult confirms');
select is((select status::text from public.profiles where id = tests.u('31')), 'suspended', 'account is removed (suspended)');
reset role;
select is((select (delete_after - removed_at)::text from public.account_removals where profile_id = tests.u('31')), '30 days', 'kept for 30 days');
select is((select count(*)::int from public.staff_mail_queue where to_user = tests.u('71') and template = 'account_removed'), 1, 'the parent is told');
create temp table first_request as select id from public.staff_actions where subject = tests.u('31') limit 1;
grant select on first_request to public;
select tests.as_user('52');
select throws_ok($$select public.staff_confirm((select id from first_request))$$, '22023', null, 'a request cannot be confirmed twice');

-- an appeal: note it, then restore before the 30 days end
select tests.as_user('51');
select throws_ok($$select public.add_appeal_note(tests.u('31'), '')$$, 'P0001', null, 'an appeal note needs text');
select lives_ok($$select public.add_appeal_note(tests.u('31'), 'Parent appealed by email; outcome pending a call')$$, 'appeal noted');
select lives_ok($$select public.restore_removed(tests.u('31'), 'Appeal upheld after talking to the parent')$$, 'restored on appeal');
select is((select status::text from public.profiles where id = tests.u('31')), 'active', 'active again');
reset role;
select is((select count(*)::int from public.account_removals where profile_id = tests.u('31')), 0, 'removal row gone');

-- the purge after 30 days
select tests.as_user('51');
select public.staff_request('remove_account', tests.u('32'), 'Account used by an adult', null, null);
select tests.as_user('52');
select public.staff_confirm((select id from public.staff_pending() limit 1));
reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
set local role service_role;
select is((public.staff_maintenance(now() + interval '10 days'))->>'purged', '0', 'nothing purged before 30 days');
select is((public.staff_maintenance(now() + interval '31 days'))->>'purged', '1', 'purged after 30 days');
reset role;
select is((select count(*)::int from public.profiles where id = tests.u('32')), 0, 'profile gone');
select is((select count(*)::int from public.families where child_id = tests.u('32')), 0, 'family link gone');
select is((select count(*)::int from public.account_events where kind = 'purged'), 1, 'purge is in the history');

-- ---------- second adult: delete now ----------
insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at)
values (tests.u('34'), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '34@example.invalid', now());
insert into public.profiles (id, role, status, display_name, grade) values (tests.u('34'), 'student', 'active', 'Person 34', 9);
select tests.as_user('51');
select lives_ok($$select public.staff_request('delete_account', tests.u('34'), 'Parent asked by email', 'parent_request', null)$$, 'delete now with a basis');
select throws_ok($$select public.staff_confirm((select id from public.staff_pending() limit 1))$$, '42501', null, 'same adult cannot confirm a deletion either');
select tests.as_user('52');
select lives_ok($$select public.staff_confirm((select id from public.staff_pending() limit 1))$$, 'the second adult confirms');
reset role;
select is((select count(*)::int from public.profiles where id = tests.u('34')), 0, 'deleted at once');
select is((select count(*)::int from public.account_events where kind = 'deleted'), 1, 'history keeps an opaque record');

-- cancel
select tests.as_user('51');
select public.staff_request('remove_account', tests.u('33'), 'Request that will be cancelled', null, null);
select lives_ok($$select public.staff_cancel((select id from public.staff_pending() limit 1))$$, 'a request can be cancelled');
select is((select count(*)::int from public.staff_pending()), 0, 'nothing waits now');

-- ---------- parent lost the email address (O-39) ----------
select tests.as_user('51');
select throws_ok($$select public.staff_request('change_parent_email', tests.u('72'), 'Parent lost access to the old inbox', null, array['known_by_operator'])$$, '22023', null, 'one check is not enough');
select throws_ok($$select public.staff_request('change_parent_email', tests.u('72'), 'Parent lost access to the old inbox', null, array['known_by_operator', 'known_by_operator'])$$, '22023', null, 'the same check twice is not two');
select throws_ok($$select public.staff_request('change_parent_email', tests.u('72'), 'Parent lost access to the old inbox', null, array['known_by_operator', 'made_up'])$$, '22023', null, 'unknown check refused');
select throws_ok($$select public.staff_request('change_parent_email', tests.u('31'), 'Not a parent account here', null, array['known_by_operator', 'coordinator_confirmed'])$$, '22023', null, 'only a parent account');
select lives_ok($$select public.staff_request('change_parent_email', tests.u('72'), 'Parent lost access to the old inbox', null, array['known_by_operator', 'coordinator_confirmed'])$$, 'two checks and a reason');
select tests.as_user('52');
select lives_ok($$select public.staff_confirm((select id from public.staff_pending() limit 1))$$, 'second adult approves');
reset role;
select is((select count(*)::int from public.staff_mail_queue where to_user = tests.u('72') and template = 'email_change_notice'), 1, 'a notice goes to the old email');
select ok((select confirmed_at is not null and executed_at is null from public.staff_actions where kind = 'change_parent_email'), 'approved, waiting for the service step');

-- the tables are closed to browsers
select tests.as_user('51');
select throws_ok($$select * from public.staff_actions$$, '42501', null, 'no direct reads of requests');
select throws_ok($$select * from public.account_events$$, '42501', null, 'no direct reads of history');
select throws_ok($$update public.account_events set reason = 'edited'$$, null, null, 'history cannot be edited');
select throws_ok($$select public.staff_maintenance(now())$$, '42501', null, 'operator cannot run the maintenance job');

select * from finish();
rollback;
