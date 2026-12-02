-- T-025 pgTAP: parent actions. A parent can rename and change consent only for their own child;
-- every action writes an audit row; service-only helpers are closed to clients.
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
  (tests.u('c1'), 'student', 'active', 'Kid One'),
  (tests.u('c2'), 'student', 'active', 'Kid Two');
insert into public.families (parent_id, child_id) values
  (tests.u('b1'), tests.u('c1')), (tests.u('b2'), tests.u('c2'));

-- rename
select tests.as_anon();
select throws_ok($$select public.set_child_display_name(tests.u('c1'), 'New Name')$$, '42501', null, 'anon cannot rename');
select tests.as_user('c1');
select throws_ok($$select public.set_child_display_name(tests.u('c1'), 'New Name')$$, '42501', null, 'child cannot use the parent rename');
select tests.as_user('b2');
select throws_ok($$select public.set_child_display_name(tests.u('c1'), 'New Name')$$, '42501', null, 'other parent cannot rename');
select tests.as_user('b1');
select is(public.set_child_display_name(tests.u('c1'), '   '), 'name_invalid', 'blank name refused');
select is(public.set_child_display_name(tests.u('c1'), repeat('x', 41)), 'name_invalid', 'long name refused');
select is(public.set_child_display_name(tests.u('c1'), '  New Name '), 'ok', 'own child renamed');
reset role;
select is((select display_name from public.profiles where id = tests.u('c1')), 'New Name', 'name is trimmed and saved');
select is((select display_name from public.profiles where id = tests.u('c2')), 'Kid Two', 'other child untouched');
select is((select count(*)::int from public.audit_log where actor = tests.u('b1') and action = 'rename_child' and target = 'profiles:' || tests.u('c1')::text),
  1, 'rename is audited with ids only');

-- consent changes are audited too
select tests.as_user('b1');
select is(public.save_consent(tests.u('c1'), 'v0', '{"account":true,"chat":false,"leaderboard":false,"photo":false,"email_reminders":false}'), 'ok', 'consent saved');
select is(public.revoke_consent(tests.u('c1')), 'ok', 'consent revoked');
reset role;
select is((select count(*)::int from public.audit_log where actor = tests.u('b1') and action = 'save_consent'), 1, 'save_consent audited');
select is((select count(*)::int from public.audit_log where actor = tests.u('b1') and action = 'revoke_consent'), 1, 'revoke_consent audited');
select is((select count(*)::int from public.audit_log where actor = tests.u('b2')), 0, 'no audit rows for a parent who did nothing');

-- service-only helpers for the password-reset function
select tests.as_user('b1');
select throws_ok($$select public.parent_owns_child(tests.u('b1'), tests.u('c1'))$$, '42501', null, 'client cannot call parent_owns_child');
select throws_ok($$select public.record_parent_action(tests.u('b1'), 'reset_child_password', 'profiles:x')$$, '42501', null, 'client cannot write audit rows');
select throws_ok($$select public.end_child_sessions(tests.u('c1'))$$, '42501', null, 'client cannot end sessions');
select tests.as_anon();
select throws_ok($$select public.parent_owns_child(tests.u('b1'), tests.u('c1'))$$, '42501', null, 'anon cannot call parent_owns_child');
reset role;
set local role service_role;
select is(public.parent_owns_child(tests.u('b1'), tests.u('c1')), true, 'service: parent owns own child');
select is(public.parent_owns_child(tests.u('b1'), tests.u('c2')), false, 'service: parent does not own another child');
select is(public.parent_owns_child(tests.u('c1'), tests.u('c1')), false, 'service: a child is not a parent');
select lives_ok($$select public.record_parent_action(tests.u('b1'), 'reset_child_password', 'profiles:' || tests.u('c1')::text)$$, 'service writes the audit row');
reset role;
select is((select count(*)::int from public.audit_log where action = 'reset_child_password'), 1, 'reset is in the audit log');

select * from finish();
rollback;
