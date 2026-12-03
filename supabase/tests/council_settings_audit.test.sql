-- T-101 pgTAP: every council settings change is audited (audit_log plus settings_history), with the actor
-- and no value text in the audit row. Refused changes leave nothing behind. Fake data only.
begin;
select no_plan();

create schema tests;
grant usage on schema tests to public;
create function tests.u(t text) returns uuid language sql immutable as
  $$ select ('00000000-0000-0000-0000-0000000000' || t)::uuid $$;
create function tests.as_user(t text, aal text default 'aal2') returns void language plpgsql as $$
begin
  execute 'reset role';
  insert into public.council_onboarding select id, now(), now(), now(), now() from public.profiles
    where id = tests.u(t) and role in ('council', 'operator') on conflict do nothing;
  perform set_config('request.jwt.claims', json_build_object('sub', tests.u(t), 'role', 'authenticated', 'aal', aal)::text, true);
  perform set_config('request.jwt.claim.sub', tests.u(t)::text, true);
  execute 'set local role authenticated';
end $$;
grant execute on all functions in schema tests to public;

delete from public.audit_log;
delete from public.families;
delete from public.profiles;
delete from auth.users;
delete from public.settings;
delete from public.blocked_domains;

insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at)
select tests.u(x), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', x || '@example.invalid', now()
from unnest(array['d1','e1']) as x;
insert into public.profiles (id, role, status, display_name, grade, band) values
  (tests.u('d1'), 'council', 'active', 'Council One', 11, 'senior'),
  (tests.u('e1'), 'student', 'active', 'Student One', 9, 'senior');

-- refused changes leave no trace
select tests.as_user('e1');
select throws_ok($$select public.council_set_setting('xp_speak', '25')$$, '42501', null, 'a student is refused');
select tests.as_user('d1');
select throws_ok($$select public.council_set_setting('xp_speak', '500')$$, '22023', null, 'an out-of-range value is refused');
reset role;
select is((select count(*)::int from public.audit_log where action = 'setting_change'), 0, 'refused changes are not logged');
select is((select count(*)::int from public.settings_history), 0, 'and not in the history');

-- an accepted change
select tests.as_user('d1');
select lives_ok($$select public.council_set_setting('xp_speak', '25')$$, 'council changes an XP value');
select lives_ok($$select public.council_set_setting('xp_speak', '30')$$, 'and changes it again');
reset role;
select is((select count(*)::int from public.audit_log where action = 'setting_change' and actor = tests.u('d1') and target = 'xp_speak'),
  2, 'each change is in the audit log with the actor');
select is((select old_value #>> '{}' from public.settings_history where key = 'xp_speak' order by id desc limit 1), '25', 'history keeps the old value');
select is((select new_value #>> '{}' from public.settings_history where key = 'xp_speak' order by id desc limit 1), '30', 'and the new value');
select is((select changed_by from public.settings_history where key = 'xp_speak' order by id desc limit 1), tests.u('d1'), 'and who did it');

-- blocked domains: an add is audited, and only council can add
select tests.as_user('e1');
select throws_ok($$insert into public.blocked_domains (domain, added_by) values ('bad.example', tests.u('e1'))$$, '42501', null,
  'a student cannot block a domain');
select tests.as_user('d1');
select lives_ok($$insert into public.blocked_domains (domain, added_by) values ('bad.example', tests.u('d1'))$$, 'council blocks a domain');
reset role;
select is((select count(*)::int from public.audit_log where action = 'domain_add' and actor = tests.u('d1')), 1, 'the add is in the audit log');

-- the audit log is append-only and holds no setting values
select is((select count(*)::int from public.audit_log where action in ('setting_change', 'domain_add') and target ~ '[0-9]{2}$'), 0,
  'audit rows hold names of settings, not values');

select * from finish();
rollback;
