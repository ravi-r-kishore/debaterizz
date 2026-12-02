-- T-022 pgTAP: create_child_records is service-role only, makes a pending child linked to one parent.
begin;
select no_plan();

delete from public.debates;
delete from public.dossiers;
delete from public.motions;
delete from public.families;
delete from public.profiles;
delete from auth.users;

insert into auth.users (id, instance_id, aud, role)
select ('00000000-0000-0000-0000-0000000000' || x)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated'
from unnest(array['b1','b2','c1','c2']) as x;
insert into public.profiles (id, role, status, display_name) values
  ('00000000-0000-0000-0000-0000000000b1', 'parent', 'pending', 'Parent One'),
  ('00000000-0000-0000-0000-0000000000b2', 'parent', 'pending', 'Parent Two (no declaration)');
insert into public.parent_declarations (parent_id, declaration_version)
  values ('00000000-0000-0000-0000-0000000000b1', 'v0');

-- clients cannot call it
set local role authenticated;
select throws_ok($$select public.create_child_records('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000b1', 'Kid', 7::smallint, 'junior', null)$$,
  '42501', null, 'authenticated users cannot call create_child_records');
set local role anon;
select throws_ok($$select public.create_child_records('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000b1', 'Kid', 7::smallint, 'junior', null)$$,
  '42501', null, 'anon cannot call create_child_records');

-- service role can
reset role;
set local role service_role;
select lives_ok($$select public.create_child_records('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000b1', 'Kid One', 7::smallint, 'junior', 'Fake School')$$,
  'service role creates a child');
select throws_ok($$select public.create_child_records('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000b2', 'Kid Two', 7::smallint, 'junior', null)$$,
  '42501', null, 'a parent without a declaration cannot get a child');
reset role;

select is((select status::text || '/' || role::text from public.profiles where id = '00000000-0000-0000-0000-0000000000c1'), 'pending/student', 'child starts pending');
select is((select count(*)::int from public.families where parent_id = '00000000-0000-0000-0000-0000000000b1' and child_id = '00000000-0000-0000-0000-0000000000c1'), 1, 'family link exists');
select is((select count(*)::int from public.profiles where id = '00000000-0000-0000-0000-0000000000c2'), 0, 'refused call left no profile');

select * from finish();
rollback;
