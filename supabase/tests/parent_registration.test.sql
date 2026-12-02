-- T-020 pgTAP: parent registration. Needs a valid invite, stores the declaration with a time,
-- cannot be repeated, and gives no powers to students or anon.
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
delete from public.families;
delete from public.profiles;
delete from auth.users;

insert into auth.users (id, instance_id, aud, role)
select tests.u(x), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated'
from unnest(array['a1','b1','b2','b3','c1']) as x;
insert into public.profiles (id, role, status, display_name) values
  (tests.u('a1'), 'student', 'active', 'Student One'),
  (tests.u('c1'), 'council', 'active', 'Council One');

select tests.as_user('c1');
create temp table codes as select public.issue_invite() as c1, public.issue_invite() as c2;
grant select on codes to public;

-- anon and existing students cannot register
select tests.as_anon();
select throws_ok($$select public.register_parent('Parent', 'v0', 'ABCDEFGHJK')$$, '42501', null, 'anon cannot register');
select tests.as_user('a1');
select throws_ok($$select public.register_parent('Parent', 'v0', 'ABCDEFGHJK')$$, '42501', null, 'an existing student cannot become a parent');

-- bad code: no registration, no declaration
select tests.as_user('b1');
select is(public.register_parent('Parent One', 'v0', 'ZZZZZZZZZZ'), 'invalid', 'wrong code is refused');
select is((select count(*)::int from public.parent_declarations), 0, 'no declaration stored for a wrong code');
select is(public.register_parent('Parent One', '', (select c1 from codes)), 'declaration_required', 'blank declaration version is refused');
select is((select status::text from public.profiles where id = tests.u('b1')), 'pending', 'unregistered profile stays pending');

-- good code
select is(public.register_parent('Parent One', 'v0', (select c1 from codes)), 'ok', 'valid code registers');
select is((select role::text from public.profiles where id = tests.u('b1')), 'parent', 'profile role is parent');
select is((select count(*)::int from public.parent_declarations where parent_id = tests.u('b1') and declared_at is not null and declaration_version = 'v0'), 1, 'declaration stored with a time and version');
select is(public.register_parent('Parent One', 'v0', (select c2 from codes)), 'already_registered', 'cannot register twice');

-- reuse
select tests.as_user('b2');
select is(public.register_parent('Parent Two', 'v0', (select c1 from codes)), 'invalid', 'a used code is refused');

-- declaration is not editable or forgeable by clients
select tests.as_user('b1');
select throws_ok($$insert into public.parent_declarations (parent_id, declaration_version) values (tests.u('b1'), 'x')$$, '42501', null, 'no direct insert');
select is((select count(*)::int from public.parent_declarations), 1, 'parent can read own declaration');
select tests.as_user('b2');
select is((select count(*)::int from public.parent_declarations), 0, 'another parent cannot see it');

select * from finish();
rollback;
