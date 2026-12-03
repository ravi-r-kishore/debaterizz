-- T-026d pgTAP: using a recovery code. Fake data only.
-- The function answers 'ok', 'wrong' or 'locked' (it does not raise, so the failure record is kept).
begin;
select no_plan();

create schema tests;
grant usage on schema tests to public;
create function tests.u(t text) returns uuid language sql immutable as
  $$ select ('00000000-0000-0000-0000-0000000000' || t)::uuid $$;
create function tests.as_user(t text, aal text default 'aal1') returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', tests.u(t), 'role', 'authenticated', 'aal', aal)::text, true);
  perform set_config('request.jwt.claim.sub', tests.u(t)::text, true);
  execute 'set local role authenticated';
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
from unnest(array['a1','a2','a3']) as x;
insert into public.profiles (id, role, status, display_name, grade) values
  (tests.u('a1'), 'operator', 'active', 'Operator', null),
  (tests.u('a2'), 'operator', 'active', 'Deputy', null),
  (tests.u('a3'), 'operator', 'active', 'No seat', null);
select is(public.bootstrap_admin(tests.u('a1'), 'operator'), 'ok', 'operator seat');
select is(public.bootstrap_admin(tests.u('a2'), 'deputy'), 'ok', 'deputy seat');
select is(public.store_recovery_codes(tests.u('a1'), array['h1','h2','h3','h4','h5','h6','h7','h8','h9','h10']), 'ok', 'codes for a1');
select is(public.store_recovery_codes(tests.u('a2'), array['k1','k2','k3','k4','k5','k6','k7','k8','k9','k10']), 'ok', 'codes for a2');

-- closed to browser roles, even for the account owner
select tests.as_user('a1', 'aal1');
select throws_ok($$select public.consume_recovery_code(tests.u('a1'), 'h1')$$, '42501', null, 'signed-in user cannot call consume_recovery_code');
select throws_ok($$select * from public.staff_recovery_codes$$, '42501', null, 'code table has no client reads');

reset role;
-- a good code works once, and never grants aal2 (the function returns only text)
select is(public.consume_recovery_code(tests.u('a1'), 'h1'), 'ok', 'a valid code is accepted');
select ok((select used_at is not null from public.staff_recovery_codes where profile_id = tests.u('a1') and code_hash = 'h1'), 'code marked used');
select is(public.consume_recovery_code(tests.u('a1'), 'h1'), 'wrong', 'the same code cannot be used twice');
-- wrong code, someone else's code and an unknown code give the same answer
select is(public.consume_recovery_code(tests.u('a1'), 'nope'), 'wrong', 'unknown code refused');
select is(public.consume_recovery_code(tests.u('a1'), 'k1'), 'wrong', 'another admin''s code refused');
select is(public.consume_recovery_code(tests.u('a3'), 'h2'), 'wrong', 'account without a seat refused');
select is((select count(*)::int from public.staff_recovery_codes where used_at is not null), 1, 'only one code used so far');

-- audit
select is((select count(*)::int from public.audit_log where action = 'admin_recovery_code_used' and actor = tests.u('a1')), 1, 'use audited');
select is((select count(*)::int from public.audit_log where action = 'admin_recovery_code_failed'), 4, 'failures audited');

-- lockout after five failures in the last hour, even for a good code
select is(public.consume_recovery_code(tests.u('a2'), 'bad1'), 'wrong', 'wrong try 1');
select is(public.consume_recovery_code(tests.u('a2'), 'bad2'), 'wrong', 'wrong try 2');
select is(public.consume_recovery_code(tests.u('a2'), 'bad3'), 'wrong', 'wrong try 3');
select is(public.consume_recovery_code(tests.u('a2'), 'bad4'), 'wrong', 'wrong try 4');
select is(public.consume_recovery_code(tests.u('a2'), 'bad5'), 'wrong', 'wrong try 5');
select is(public.consume_recovery_code(tests.u('a2'), 'k1'), 'locked', 'locked after five wrong tries');
select is((select count(*)::int from public.staff_recovery_codes where profile_id = tests.u('a2') and used_at is not null), 0, 'locked account used no code');

select * from finish();
rollback;
