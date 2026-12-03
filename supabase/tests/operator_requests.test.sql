-- T-093c pgTAP: data requests (access, correction, withdraw consent, erasure, complaint), due dates, reminders,
-- erasure with a minimal tombstone. Seat holders with the authenticator only. Fake data only.
begin;
select no_plan();

create schema tests;
grant usage on schema tests to public;
create function tests.u(t text) returns uuid language sql immutable as
  $$ select ('00000000-0000-0000-0000-0000000000' || t)::uuid $$;
create function tests.as_user(t text, aal text default 'aal2') returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', tests.u(t), 'role', 'authenticated', 'aal', aal)::text, true);
  perform set_config('request.jwt.claim.sub', tests.u(t)::text, true);
  execute 'set local role authenticated';
end $$;
grant execute on all functions in schema tests to public;

delete from public.staff_seats;
delete from public.families;
delete from public.debates;
delete from public.motions;
delete from public.profiles;
delete from auth.users;

insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at)
select tests.u(x), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', x || '@example.invalid', now()
from unnest(array['31','32','33','41','51','52','71','72']) as x;
insert into public.profiles (id, role, status, display_name, grade, school_text)
select tests.u(x),
  case when x in ('51','52') then 'operator' when x = '41' then 'council' when x in ('71','72') then 'parent'
       when x = '33' then 'mentor' else 'student' end::public.user_role,
  'active', 'Person ' || x, case when x in ('31','32','33') then 10 end, case when x in ('31','32') then 'Fake School' end
from unnest(array['31','32','33','41','51','52','71','72']) as x;
insert into public.staff_seats (profile_id, seat) values (tests.u('51'), 'operator'), (tests.u('52'), 'deputy');
insert into public.families (parent_id, child_id, consented_at) values (tests.u('71'), tests.u('31'), now()), (tests.u('72'), tests.u('32'), now());
insert into public.consents (parent_id, child_id, version, scope) values
  (tests.u('71'), tests.u('31'), 'v1', '{"photo": false, "chat": true, "leaderboard": false}'),
  (tests.u('72'), tests.u('32'), 'v1', '{"photo": false, "chat": false, "leaderboard": false}');
insert into public.motions (id, text, status) values (tests.u('a1'), 'This house approves fake motions', 'approved');
insert into public.debates (id, motion_id, starts_at, status) values (tests.u('b1'), tests.u('a1'), now() + interval '3 days', 'scheduled');
insert into public.chat_messages (debate_id, user_id, text) values (tests.u('b1'), tests.u('31'), 'hello from the fake child');

create temp table req (label text primary key, id bigint);
grant all on req to public;

-- ---------- who may use it ----------
select tests.as_user('31');
select throws_ok($$select public.request_open('access', tests.u('71'), tests.u('31'), 'registered_email', null)$$, '42501', null, 'student cannot open a request');
select tests.as_user('71');
select throws_ok($$select * from public.request_list()$$, '42501', null, 'a parent cannot read the log');
select tests.as_user('41');
select throws_ok($$select * from public.request_list()$$, '42501', null, 'council cannot read the log');
select tests.as_user('51', 'aal1');
select throws_ok($$select * from public.request_list()$$, '42501', null, 'no authenticator, no log');

-- ---------- intake ----------
select tests.as_user('51');
select throws_ok($$select public.request_open('access', tests.u('71'), tests.u('31'), null, null)$$, '22023', null, 'the identity check must be recorded');
select throws_ok($$select public.request_open('access', tests.u('71'), tests.u('31'), 'a friend said so', null)$$, '22023', null, 'unknown identity check refused');
select throws_ok($$select public.request_open('delete_everything', tests.u('71'), tests.u('31'), 'registered_email', null)$$, '22023', null, 'unknown kind refused');
select throws_ok($$select public.request_open('access', tests.u('72'), tests.u('31'), 'registered_email', null)$$, '22023', null, 'the child must belong to that parent');
select throws_ok($$select public.request_open('access', tests.u('31'), tests.u('31'), 'registered_email', null)$$, '22023', null, 'the asker must be a parent');
insert into req select 'access', public.request_open('access', tests.u('71'), tests.u('31'), 'registered_email', 'Asked through the contact form');
insert into req select 'correction', public.request_open('correction', tests.u('71'), tests.u('31'), 'registered_email', null);
insert into req select 'complaint', public.request_open('complaint', tests.u('72'), null, 'registered_email', 'Unhappy with a reply');
select is((select count(*)::int from public.request_list()), 3, 'three requests logged');
select is((select (due_at::date - received_at::date) from public.request_list() where id = (select id from req where label = 'access')), 30, 'due in 30 days');
select is((select status from public.request_list() where id = (select id from req where label = 'access')), 'open', 'starts open');

select lives_ok($$select public.request_acknowledge((select id from req where label = 'access'))$$, 'acknowledge');
select is((select status from public.request_list() where id = (select id from req where label = 'access')), 'acknowledged', 'now acknowledged');
reset role;
select is((select count(*)::int from public.staff_mail_queue where to_user = tests.u('71') and template = 'request_acknowledged'), 1, 'the parent is told it was received');

-- ---------- access export ----------
select tests.as_user('51');
select throws_ok($$select public.request_access_export((select id from req where label = 'correction'))$$, '22023', null, 'export only for an access request');
select ok((public.request_access_export((select id from req where label = 'access'))) ? 'profile', 'export for the access request');
select ok((public.request_access_export((select id from req where label = 'access')))->'chat_messages' @> '[{"text": "hello from the fake child"}]'::jsonb, 'it holds the same data the dashboard export does');
select ok((select count(*) from public.lookup_log(50, 0) where reason like 'Data request %') >= 1, 'the export is in the lookup log');
select tests.as_user('41');
select throws_ok($$select public.request_access_export(1)$$, '42501', null, 'council cannot export');

-- ---------- correction: school text only, with a reason ----------
select tests.as_user('51');
select throws_ok($$select public.request_correct_school((select id from req where label = 'correction'), 'New School', '')$$, 'P0001', null, 'a correction needs a reason');
select throws_ok($$select public.request_correct_school((select id from req where label = 'correction'), repeat('x', 81), 'Parent sent the correct name')$$, '22023', null, 'too long refused');
select lives_ok($$select public.request_correct_school((select id from req where label = 'correction'), 'New School', 'Parent sent the correct name')$$, 'school text corrected');
select is((select school_text from public.profiles where id = tests.u('31')), 'New School', 'changed');
select is((select display_name from public.profiles where id = tests.u('31')), 'Person 31', 'the display name is the parent''s to change');
select throws_ok($$select public.request_correct_school((select id from req where label = 'access'), 'New School', 'Wrong kind of request')$$, '22023', null, 'only on a correction request');
reset role;
select is((select count(*)::int from public.staff_mail_queue where to_user = tests.u('71') and template = 'data_corrected'), 1, 'the parent is told');

-- ---------- close ----------
select tests.as_user('51');
select lives_ok($$select public.request_close((select id from req where label = 'correction'), 'done', 'School text corrected and the parent told')$$, 'close a correction');
select throws_ok($$select public.request_close((select id from req where label = 'complaint'), 'maybe', 'x')$$, '22023', null, 'outcome must be done or refused');
select throws_ok($$select public.request_close((select id from req where label = 'complaint'), 'done', '')$$, 'P0001', null, 'closing needs a note');
select lives_ok($$select public.request_close((select id from req where label = 'complaint'), 'done', 'Replied and resolved with the parent')$$, 'close a complaint');
select throws_ok($$select public.request_close((select id from req where label = 'complaint'), 'done', 'Closing it again')$$, '22023', null, 'cannot close twice');

-- ---------- withdraw consent: lock now, delete in 30 days, restorable ----------
select tests.as_user('51');
insert into req select 'withdraw', public.request_open('withdraw_consent', tests.u('72'), tests.u('32'), 'registered_email', null);
select lives_ok($$select public.request_withdraw_consent((select id from req where label = 'withdraw'))$$, 'withdraw consent');
select is((select status::text from public.profiles where id = tests.u('32')), 'suspended', 'the account locks at once');
reset role;
select is((select (delete_after - removed_at)::text from public.account_removals where profile_id = tests.u('32')), '30 days', 'deletion follows in 30 days');
select ok((select revoked_at is not null from public.families where child_id = tests.u('32')), 'the family link shows consent withdrawn');
select ok((select revoked_at is not null from public.consents where child_id = tests.u('32')), 'the consent record is revoked');
select is((select count(*)::int from public.staff_mail_queue where to_user = tests.u('72') and template = 'consent_withdrawn'), 1, 'the parent is told');
select tests.as_user('51');
select lives_ok($$select public.restore_removed(tests.u('32'), 'Parent asked to restore the account')$$, 'the parent can restore it');
select is((select status::text from public.profiles where id = tests.u('32')), 'active', 'active again');

-- ---------- erasure: second adult, tombstone only ----------
select tests.as_user('51');
insert into req select 'erase', public.request_open('erasure', tests.u('71'), tests.u('31'), 'registered_email', null);
select lives_ok($$select public.request_erase_start((select id from req where label = 'erase'))$$, 'start an erasure');
select throws_ok($$select public.request_erase_start((select id from req where label = 'erase'))$$, '22023', null, 'not twice');
select is((select count(*)::int from public.profiles where id = tests.u('31')), 1, 'nothing is erased before the second adult confirms');
select throws_ok($$select public.staff_confirm((select id from public.staff_pending() where kind = 'delete_account' limit 1))$$, '42501', null, 'the same adult cannot confirm');
select tests.as_user('52');
select lives_ok($$select public.staff_confirm((select id from public.staff_pending() where kind = 'delete_account' limit 1))$$, 'the second adult confirms');
reset role;
select is((select count(*)::int from public.profiles where id = tests.u('31')), 0, 'profile gone');
select is((select count(*)::int from public.families where child_id = tests.u('31')), 0, 'family link gone');
select is((select count(*)::int from public.chat_messages where user_id = tests.u('31')), 0, 'chat gone');
select is((select count(*)::int from public.consents where child_id = tests.u('31')), 0, 'consent rows gone');
select is((select count(*)::int from public.erasure_tombstones), 1, 'one tombstone');
select is((select consent_versions from public.erasure_tombstones), array['v1'], 'it keeps the consent version');
select ok((select subject_hash <> tests.u('31')::text and char_length(subject_hash) = 64 from public.erasure_tombstones), 'and a hashed id, not the id');
select is((select request_id from public.erasure_tombstones), (select id from req where label = 'erase'), 'and the request number');
select is((select count(*)::int from public.account_events where subject = tests.u('31') and (reason is not null or detail is not null)), 0, 'no reasons or notes about the child remain');
select is((select count(*)::int from public.lookup_reasons where subject = tests.u('31') and reason not like '(cleared%'), 0, 'lookup reasons about the child are cleared');
select is((select count(*)::int from public.staff_actions where subject = tests.u('31')), 0, 'request records about the child are gone');
select is((select status from public.data_requests where id = (select id from req where label = 'erase')), 'done', 'the request is closed');
select ok((select child_id is null from public.data_requests where id = (select id from req where label = 'erase')), 'the log no longer holds the child id');
select is((select count(*)::int from public.staff_mail_queue where to_user = tests.u('71') and template = 'account_deleted'), 1, 'the parent is told');

-- ---------- reminders: ack within 2 days, due soon ----------
select tests.as_user('51');
insert into req select 'late', public.request_open('access', tests.u('72'), tests.u('32'), 'registered_email', null);
reset role;
update public.data_requests set received_at = now() - interval '3 days', due_at = now() + interval '27 days'
  where id = (select id from req where label = 'late');
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
set local role service_role;
select is((public.staff_maintenance(now()))->>'flagged', '2', 'both adults get a late-acknowledgement notice');
select is((public.staff_maintenance(now()))->>'flagged', '0', 'no repeats');
select is((public.staff_maintenance(now() + interval '23 days'))->>'flagged', '2', 'and a due-soon notice later');
reset role;
select tests.as_user('52');
select is((select count(*)::int from public.my_staff_notices() where body like '%data request%'), 2, 'the deputy sees both notices');
select ok(not exists (select 1 from public.my_staff_notices() where body like '%Person%'), 'notices carry no names');

-- ---------- the Today card ----------
select tests.as_user('51');
select is((public.operator_today()->>'data_requests')::int, 2, 'Today counts open requests');
select ok((public.operator_today()->>'data_requests_due_days')::int between 25 and 27, 'and shows the days left on the soonest');

-- ---------- closed to browsers ----------
select throws_ok($$select * from public.data_requests$$, '42501', null, 'no direct reads of the log');
select throws_ok($$select * from public.erasure_tombstones$$, '42501', null, 'no direct reads of tombstones');
select throws_ok($$select public.erase_subject(tests.u('32'), null)$$, '42501', null, 'erase_subject is not callable from a browser');

select * from finish();
rollback;
