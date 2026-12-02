-- T-026a pgTAP: first-admin bootstrap, Deputy rule, handing over. Fake data only.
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
from unnest(array['a1','a2','a3','b1','c1','e3']) as x;
insert into public.profiles (id, role, status, display_name, grade) values
  (tests.u('a1'), 'operator', 'active', 'Operator', null),
  (tests.u('a2'), 'operator', 'active', 'Deputy', null),
  (tests.u('a3'), 'operator', 'active', 'New adult', null),
  (tests.u('b1'), 'parent', 'pending', 'Parent One', null),
  (tests.u('c1'), 'student', 'active', 'Kid One', 7),
  (tests.u('e3'), 'parent', 'active', 'Parent Two', null);
insert into public.families (parent_id, child_id) values (tests.u('b1'), tests.u('c1'));
insert into public.parent_declarations (parent_id, declaration_version, declared_at) values (tests.u('b1'), 'v0', now());

-- bootstrap functions are closed to browser roles
select tests.as_user('a1', 'aal2');
select throws_ok($$select public.bootstrap_admin(tests.u('a1'), 'operator')$$, '42501', null, 'signed-in user cannot call bootstrap_admin');
select throws_ok($$select public.store_recovery_codes(tests.u('a1'), array['x'])$$, '42501', null, 'signed-in user cannot store recovery codes');
select throws_ok($$select * from public.staff_seats$$, '42501', null, 'seat table has no client reads');

-- no Deputy: banner shows and approval is refused
reset role;
select is(public.bootstrap_admin(tests.u('a1'), 'operator'), 'ok', 'first operator seat created');
select throws_ok($$select public.bootstrap_admin(tests.u('a3'), 'operator')$$, '55000', null, 'second run for the operator is refused');
select throws_ok($$select public.bootstrap_admin(tests.u('b1'), 'deputy')$$, '22023', null, 'a parent account cannot take an admin seat');
select throws_ok($$select public.bootstrap_admin(tests.u('a1'), 'deputy')$$, '22023', null, 'one person cannot hold both seats');
select tests.as_user('a1', 'aal2');
select ok(public.admin_needs_deputy(), 'banner flag is on without a Deputy');
select throws_ok($$select public.decide_family(tests.u('b1'), 'approve', null)$$, '55000', null, 'approve blocked without a Deputy');
select is(public.decide_family(tests.u('b1'), 'ask_more', 'Please confirm your child''s school.'), 'ok', 'other decisions still allowed without a Deputy');

-- Deputy created
reset role;
select throws_ok($$select public.bootstrap_admin(tests.u('a2'), 'operator')$$, '55000', null, 'operator seat cannot be bootstrapped twice');
select is(public.bootstrap_admin(tests.u('a2'), 'deputy'), 'ok', 'deputy seat created');
select throws_ok($$select public.bootstrap_admin(tests.u('a3'), 'deputy')$$, '55000', null, 'deputy cannot be bootstrapped twice');
select tests.as_user('a1', 'aal2');
select ok(not public.admin_needs_deputy(), 'banner flag off once a Deputy exists');
select is(public.decide_family(tests.u('b1'), 'approve', null), 'ok', 'approve allowed with a Deputy');
select tests.as_user('a3', 'aal2');
select throws_ok($$select public.admin_needs_deputy()$$, '42501', null, 'operator-role account without a seat cannot use admin tools');
select throws_ok($$select public.add_admin_seat(tests.u('a3'), 'operator')$$, '42501', null, 'seatless operator cannot add seats');

-- an admin account has no parent powers
reset role;
select throws_ok($$insert into public.families (parent_id, child_id) values (tests.u('a1'), tests.u('c1'))$$, '22023', null, 'operator cannot be linked as a parent');
select tests.as_user('a1', 'aal2');
select throws_ok($$select public.parent_owns_child(tests.u('a1'), tests.u('c1'))$$, '42501', null, 'parent ownership helper closed to the operator');
select throws_ok($$select public.add_admin_seat(tests.u('b1'), 'deputy')$$, '22023', null, 'cannot add a parent as admin');

-- handing over: add new, then remove old; at least two adults at every step
select tests.as_user('a1', 'aal1');
select throws_ok($$select public.add_admin_seat(tests.u('a3'), 'deputy')$$, '42501', null, 'adding needs the authenticator app');
select tests.as_user('a1', 'aal2');
select is(public.add_admin_seat(tests.u('a3'), 'deputy'), 'ok', 'remaining adult adds the new one');
select throws_ok($$select public.add_admin_seat(tests.u('a3'), 'deputy')$$, '22023', null, 'already has a seat');
select throws_ok($$select public.remove_admin_seat(tests.u('a1'))$$, '22023', null, 'cannot remove yourself');
select is(public.remove_admin_seat(tests.u('a2')), 'ok', 'old deputy removed after the new one was added');
select throws_ok($$select public.remove_admin_seat(tests.u('a3'))$$, '55000', null, 'removal that leaves fewer than two adults is refused');
reset role;
select is((select count(*)::int from public.staff_seats), 2, 'two seats remain');
select is((select role::text from public.profiles where id = tests.u('a2')), 'student', 'removed admin loses operator role');
select is((select status::text from public.profiles where id = tests.u('a2')), 'suspended', 'removed admin account is suspended');
select is((select count(*)::int from public.audit_log where action in ('admin_seat_add', 'admin_seat_remove')), 2, 'handover audited');

-- recovery codes
select is(public.store_recovery_codes(tests.u('a1'), array['h1','h2','h3','h4','h5','h6','h7','h8','h9','h10']), 'ok', 'ten recovery code hashes stored');
select throws_ok($$select public.store_recovery_codes(tests.u('a1'), array['h1'])$$, '22023', null, 'exactly ten codes needed');
select throws_ok($$select public.store_recovery_codes(tests.u('a1'), array['h1','h2','h3','h4','h5','h6','h7','h8','h9','h10'])$$, '55000', null, 'codes are stored once');

select * from finish();
rollback;
