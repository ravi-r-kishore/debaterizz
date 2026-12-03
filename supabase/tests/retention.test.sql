-- T-092 pgTAP: retention jobs. Chat deleted after 90 days; accounts inactive 12 months get a warning, then are
-- deleted. Values come from settings. The clock is a parameter, so dates are mocked. Fake data only.
begin;
select no_plan();

create schema tests;
grant usage on schema tests to public;
create function tests.u(t text) returns uuid language sql immutable as
  $$ select ('00000000-0000-0000-0000-0000000000' || t)::uuid $$;
create function tests.as_user(t text) returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', tests.u(t), 'role', 'authenticated', 'aal', 'aal1')::text, true);
  perform set_config('request.jwt.claim.sub', tests.u(t)::text, true);
  execute 'set local role authenticated';
end $$;
grant execute on all functions in schema tests to public;

delete from public.settings where key like 'retention.%';
delete from public.debates;
delete from public.motions;
delete from public.families;
delete from public.profiles;
delete from auth.users;

insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at)
select tests.u(x), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', x || '@example.invalid', now()
from unnest(array['31','32','33','51','71']) as x;
-- 31 active, 32 inactive 13 months, 33 inactive 11.5 months (inside the warning window), 51 council inactive, 71 parent
insert into public.profiles (id, role, status, display_name, grade)
select tests.u(x), case x when '51' then 'council' when '71' then 'parent' else 'student' end::public.user_role,
  'active', 'Person ' || x, case when x in ('31','32','33') then 10 end
from unnest(array['31','32','33','51','71']) as x;
insert into public.families (parent_id, child_id)
select tests.u('71'), tests.u(x) from unnest(array['31','32','33']) as x;

update public.profiles set last_active_at = timestamptz '2027-01-01' - interval '2 days' where id = tests.u('31');
update public.profiles set last_active_at = timestamptz '2027-01-01' - interval '13 months' where id = tests.u('32');
update public.profiles set last_active_at = timestamptz '2027-01-01' - interval '11 months 20 days' where id = tests.u('33');
update public.profiles set last_active_at = timestamptz '2027-01-01' - interval '5 years' where id = tests.u('51');

insert into public.motions (id, text, status) values ('00000000-0000-0000-0000-0000000000a1', 'This house would test', 'approved');
insert into public.debates (id, motion_id, starts_at) values ('00000000-0000-0000-0000-0000000000d1',
  '00000000-0000-0000-0000-0000000000a1', timestamptz '2026-06-01');
insert into public.chat_messages (debate_id, user_id, text, at) values
  ('00000000-0000-0000-0000-0000000000d1', tests.u('31'), 'old', timestamptz '2027-01-01' - interval '91 days'),
  ('00000000-0000-0000-0000-0000000000d1', tests.u('33'), 'recent', timestamptz '2027-01-01' - interval '89 days');

-- who may run it
select tests.as_user('31');
select throws_ok($$select public.retention_run(timestamptz '2027-01-01')$$, '42501', null, 'a student cannot run retention');
select lives_ok($$select public.touch_active()$$, 'a signed-in person can mark themselves active');
reset role;
select set_config('request.jwt.claims', '', true), set_config('request.jwt.claim.sub', '', true);

-- settings defaults and overrides are read through one helper
select is(public.retention_setting('chat_days'), 90, 'default chat days is 90');
select is(public.retention_setting('inactive_months'), 12, 'default inactive months is 12');
select is(public.retention_setting('warning_days'), 30, 'default warning days is 30');

-- first run
select public.retention_run(timestamptz '2027-01-01');
select is((select count(*)::int from public.chat_messages where text = 'old'), 0, 'chat older than 90 days is deleted');
select is((select count(*)::int from public.chat_messages where text = 'recent'), 1, 'chat younger than 90 days stays');
select is((select count(*)::int from public.retention_warnings where user_id = tests.u('32')), 1, 'inactive 13 months: warned');
select is((select count(*)::int from public.retention_warnings where user_id = tests.u('33')), 1, '11 months 20 days: warned, deletion is 30 days away');
select is((select count(*)::int from public.retention_warnings where user_id = tests.u('31')), 0, 'active account: not warned');
select is((select count(*)::int from public.retention_warnings where user_id = tests.u('51')), 0, 'council accounts are never touched');
select is((select count(*)::int from public.profiles where id = tests.u('32')), 1, 'a warned account is not deleted on the same day');
select is((select count(*)::int from public.audit_log where action = 'retention_warn'), 2, 'warnings are audited');

-- running again the same day changes nothing
select public.retention_run(timestamptz '2027-01-01');
select is((select count(*)::int from public.retention_warnings), 2, 'a second run makes no extra warnings');

-- mail goes to the parent of a child, with the delete date and no child name
select is((select count(*)::int from public.retention_mail_pending()), 2, 'two warning mails are waiting');
select is((select count(distinct to_user)::int from public.retention_mail_pending()), 1, 'both go to the parent');
select is((select to_user from public.retention_mail_pending() limit 1), tests.u('71'), 'the recipient is the parent');
select public.retention_mail_done(array(select warning_id from public.retention_mail_pending()));
select is((select count(*)::int from public.retention_mail_pending()), 0, 'sent warnings leave the mail list');

-- 29 days later: still inside the warning period, nobody deleted
select public.retention_run(timestamptz '2027-01-30');
select is((select count(*)::int from public.profiles where id = tests.u('32')), 1, 'day 29: still there');

-- the child of 33 logs in during the warning period: the warning is cancelled
update public.profiles set last_active_at = timestamptz '2027-01-20' where id = tests.u('33');

-- 31 days later: 32 deleted, 33 kept
select public.retention_run(timestamptz '2027-02-01');
select is((select count(*)::int from public.profiles where id = tests.u('32')), 0, 'warned and still inactive after 30 days: deleted');
select is((select count(*)::int from auth.users where id = tests.u('32')), 0, 'the login is deleted too');
select is((select count(*)::int from public.profiles where id = tests.u('33')), 1, 'came back: kept');
select is((select count(*)::int from public.retention_warnings where user_id = tests.u('33')), 0, 'came back: warning cleared');
select is((select count(*)::int from public.profiles where id = tests.u('31')), 1, 'active account kept');
select is((select count(*)::int from public.profiles where id = tests.u('71')), 1, 'the parent account is kept');
select is((select count(*)::int from public.audit_log where action = 'retention_delete'), 1, 'the deletion is audited');
select is((select count(*)::int from public.audit_log where action = 'retention_delete' and target like '%Person%'), 0, 'the audit row holds no name');

-- settings change the numbers
insert into public.settings (key, value) values ('retention.chat_days', '10'), ('retention.warning_days', '5');
select is(public.retention_setting('chat_days'), 10, 'chat days comes from settings');
select is(public.retention_setting('warning_days'), 5, 'warning days comes from settings');
select public.retention_run(timestamptz '2027-01-01' + interval '95 days');
select is((select count(*)::int from public.chat_messages), 0, 'with 10 days, the remaining chat message goes');

select * from finish();
rollback;
