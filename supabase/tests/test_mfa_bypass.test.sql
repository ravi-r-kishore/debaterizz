-- pgTAP: the test-only authenticator bypass. Off by default; only for @example.invalid accounts; real admins never skip it.
begin;
select no_plan();

delete from public.settings where key = 'test_mfa_bypass';
delete from public.profiles;
delete from auth.users;
insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-000000000a01', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'test-council@example.invalid', now()),
  ('00000000-0000-0000-0000-000000000a02', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'real-council@school.example', now());
insert into public.profiles (id, role, status, display_name, grade) values
  ('00000000-0000-0000-0000-000000000a01', 'council', 'active', 'Test Council', 12),
  ('00000000-0000-0000-0000-000000000a02', 'council', 'active', 'Real Council', 12);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000a01","role":"authenticated","aal":"aal1"}', true);
select is(public.is_admin_mfa(), false, 'flag off: a test council account still needs the authenticator');

reset role;
insert into public.settings (key, value) values ('test_mfa_bypass', 'true'::jsonb);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000a01","role":"authenticated","aal":"aal1"}', true);
select is(public.is_admin_mfa(), true, 'flag on: a @example.invalid council account passes without the authenticator');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000a02","role":"authenticated","aal":"aal1"}', true);
select is(public.is_admin_mfa(), false, 'flag on: a real council account still needs the authenticator');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000a02","role":"authenticated","aal":"aal2"}', true);
select is(public.is_admin_mfa(), true, 'a real council account with the authenticator passes');

reset role;
set local role anon;
select throws_ok($$select public.test_mfa_bypass()$$, '42501', null, 'not callable when logged out');

select * from finish();
rollback;
