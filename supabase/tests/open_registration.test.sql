-- 2026-12-17 pgTAP: open registration (no invite code) and Grade 5.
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
from unnest(array['a1','b1','b2']) as x;
insert into public.profiles (id, role, status, display_name) values
  (tests.u('a1'), 'student', 'active', 'Student One');

select tests.as_anon();
select throws_ok($$select public.register_parent('Parent', 'v0')$$, '42501', null, 'anon cannot register');
select tests.as_user('a1');
select throws_ok($$select public.register_parent('Parent', 'v0')$$, '42501', null, 'a student cannot become a parent');

select tests.as_user('b1');
select is(public.register_parent('Parent One', ''), 'declaration_required', 'a declaration is still required');
select is(public.register_parent('', 'v0'), 'name_required', 'a name is still required');
select is(public.register_parent('Parent One', 'v0'), 'ok', 'registers without an invite code');
select is(public.register_parent('Parent One', 'v0'), 'already_registered', 'cannot register twice');
select is((select status::text from public.profiles where id = tests.u('b1')), 'pending', 'a new parent still waits for the Operator check');
select is((select count(*)::int from public.parent_declarations where parent_id = tests.u('b1')), 1, 'the declaration is stored');

select tests.as_user('b2');
select is((select count(*)::int from public.parent_declarations), 0, 'another parent cannot see it');

reset role;
select lives_ok($$update public.profiles set grade = 5 where id = tests.u('a1')$$, 'Grade 5 is allowed');
select throws_ok($$update public.profiles set grade = 4 where id = tests.u('a1')$$, '23514', null, 'Grade 4 is not');

select * from finish();
rollback;
