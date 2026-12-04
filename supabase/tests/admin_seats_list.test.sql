-- T-144c2c pgTAP: admin_seats_list (read of seats and hand-over candidates). Fake data only.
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
from unnest(array['a1','a2','a3','a4','e3']) as x;
insert into public.profiles (id, role, status, display_name, grade) values
  (tests.u('a1'), 'operator', 'active', 'Operator', null),
  (tests.u('a2'), 'operator', 'active', 'Deputy', null),
  (tests.u('a3'), 'operator', 'active', 'New adult', null),
  (tests.u('a4'), 'operator', 'suspended', 'Gone adult', null),
  (tests.u('e3'), 'parent', 'active', 'Parent Two', null);
reset role;
select is(public.bootstrap_admin(tests.u('a1'), 'operator'), 'ok', 'operator seat created');
select is(public.bootstrap_admin(tests.u('a2'), 'deputy'), 'ok', 'deputy seat created');

select tests.as_user('e3', 'aal2');
select throws_ok($$select * from public.admin_seats_list()$$, '42501', null, 'a parent cannot read the seats');
select tests.as_user('a3', 'aal2');
select throws_ok($$select * from public.admin_seats_list()$$, '42501', null, 'an operator-role account without a seat cannot read the seats');
select tests.as_user('a1', 'aal1');
select throws_ok($$select * from public.admin_seats_list()$$, '42501', null, 'a seat holder without the authenticator cannot read the seats');

select tests.as_user('a1', 'aal2');
select is((select count(*) from public.admin_seats_list() where seat is not null), 2::bigint, 'two seats listed');
select is((select seat from public.admin_seats_list() where profile_id = tests.u('a1')), 'operator', 'operator seat shown');
select is((select is_me from public.admin_seats_list() where profile_id = tests.u('a1')), true, 'own row marked');
select is((select is_me from public.admin_seats_list() where profile_id = tests.u('a2')), false, 'other row not marked');
select is((select count(*) from public.admin_seats_list() where seat is null), 1::bigint, 'one candidate listed');
select is((select display_name from public.admin_seats_list() where seat is null), 'New adult', 'the seatless active admin-only account is the candidate');
select is((select count(*) from public.admin_seats_list() where profile_id in (tests.u('a4'), tests.u('e3'))), 0::bigint, 'suspended and parent accounts are not listed');

select tests.as_user('a2', 'aal2');
select is((select count(*) from public.admin_seats_list()), 3::bigint, 'the deputy sees the same list');

-- hand-over never leaves fewer than two adults
select throws_ok($$select public.remove_admin_seat(tests.u('a1'))$$, '55000', null, 'removing the operator before adding a new one is refused');
select is(public.add_admin_seat(tests.u('a3'), 'operator'), 'ok', 'add the new adult first');
select is((select count(*) from public.admin_seats_list() where seat is null), 0::bigint, 'no candidates once seated');
select is(public.remove_admin_seat(tests.u('a1')), 'ok', 'then remove the old one');
select tests.as_user('a3', 'aal2');
select throws_ok($$select public.remove_admin_seat(tests.u('a2'))$$, '55000', null, 'cannot drop below an operator and a deputy');

select * from finish();
rollback;
