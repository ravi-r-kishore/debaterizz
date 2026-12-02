-- T-015 pgTAP: audit trigger completeness and tamper resistance.
-- Not yet run: needs local Supabase via Docker (see PROGRESS.md notes).
begin;
select plan(7);

insert into auth.users (id, instance_id, aud, role) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated');
insert into public.profiles (id, role, status, display_name) values
  ('00000000-0000-0000-0000-0000000000c1', 'council', 'active', 'Test Council 1'),
  ('00000000-0000-0000-0000-0000000000a1', 'student', 'active', 'Test Student 1');

-- A council action is logged.
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000c1';
insert into public.motions (text, submitted_by)
  values ('This house would test the audit log', '00000000-0000-0000-0000-0000000000c1');
select is(
  (select count(*)::int from public.audit_log where action = 'INSERT' and target like 'motions:%'),
  1, 'council insert is logged');

-- A student action is not logged.
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a1';
update public.profiles set display_name = 'Test Student One'
  where id = '00000000-0000-0000-0000-0000000000a1';
select is(
  (select count(*)::int from public.audit_log where actor = '00000000-0000-0000-0000-0000000000a1'),
  0, 'student change is not logged');

-- Tamper resistance, even as the table owner.
select throws_ok($$update public.audit_log set action = 'x'$$, null, null, 'update blocked');
select throws_ok($$delete from public.audit_log$$, null, null, 'delete blocked');
select throws_ok($$truncate public.audit_log$$, null, null, 'truncate blocked');

select ok(not has_table_privilege('authenticated', 'public.audit_log', 'UPDATE'), 'authenticated cannot update');
select ok(not has_table_privilege('anon', 'public.audit_log', 'DELETE'), 'anon cannot delete');

select * from finish();
rollback;
