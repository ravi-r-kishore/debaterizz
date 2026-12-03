-- T-093d pgTAP: serious concerns. Incident records are restricted to the two adults, the council's
-- "Call the Operator" alerts both, the contact sheet, the maintenance switch and its sessions. Fake data only.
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
delete from public.profiles;
delete from auth.users;

insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at)
select tests.u(x), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', x || '@example.invalid', now()
from unnest(array['31','41','51','52','71']) as x;
insert into public.profiles (id, role, status, display_name, grade)
select tests.u(x),
  case when x in ('51','52') then 'operator' when x = '41' then 'council' when x = '71' then 'parent' else 'student' end::public.user_role,
  'active', 'Person ' || x, case when x = '31' then 10 end
from unnest(array['31','41','51','52','71']) as x;
insert into public.staff_seats (profile_id, seat) values (tests.u('51'), 'operator'), (tests.u('52'), 'deputy');
insert into public.families (parent_id, child_id, consented_at) values (tests.u('71'), tests.u('31'), now());

-- ---------- only the two adults open or read incidents ----------
select tests.as_user('41');
select throws_ok($$select public.incident_open('manual', null, 2, 'Copy of a fake worrying post', 'council tries')$$, '42501', null, 'council cannot open an incident');
select throws_ok($$select * from public.incident_list()$$, '42501', null, 'council cannot list incidents');
select throws_ok($$select * from public.escalations_list()$$, '42501', null, 'council cannot see the escalations list');
select tests.as_user('31');
select throws_ok($$select * from public.incident_list()$$, '42501', null, 'student cannot list incidents');
select tests.as_user('51', 'aal1');
select throws_ok($$select * from public.incident_list()$$, '42501', null, 'no authenticator, no incidents');
select tests.as_user('41');
select throws_ok($$select count(*) from public.incidents$$, '42501', null, 'the tables are closed to direct reads');

-- ---------- opening and the timeline ----------
select tests.as_user('51');
select throws_ok($$select public.incident_open('manual', null, 4, 'Copy', 'x')$$, '22023', null, 'level must be 1 to 3');
select throws_ok($$select public.incident_open('manual', null, 2, '', 'a note')$$, 'P0001', null, 'a content copy is required');
create temp table t_inc (id bigint);
grant all on t_inc to public;
insert into t_inc select public.incident_open('manual', null, 3, 'Copy of a fake worrying post', 'Opened by the Operator');
select ok((select count(*) from t_inc) = 1, 'operator opens an incident');
select is(jsonb_array_length(public.incident_get((select id from t_inc))->'timeline'), 1, 'opening writes the first timeline entry');
select is(public.incident_get((select id from t_inc))->>'content_copy', 'Copy of a fake worrying post', 'the content copy is kept');
select public.incident_add_event((select id from t_inc), 'parent_told', 'Phoned the parent');
select throws_ok($$select public.incident_add_event((select id from t_inc), 'made_up', 'x')$$, '22023', null, 'unknown event kind refused');
select is(jsonb_array_length(public.incident_get((select id from t_inc))->'timeline'), 2, 'timeline grows');
select tests.as_user('52');
select is(jsonb_array_length(public.incident_get((select id from t_inc))->'timeline'), 2, 'the deputy can open the same record');

-- a level 3 cannot close without the review note
select throws_ok(format($$select public.incident_close(%s, 'Handled with the parent', null)$$, (select id from t_inc)), 'P0001', null, 'level 3 needs the review note to close');
select public.incident_close((select id from t_inc), 'Handled with the parent', 'Nothing like this reached the site again; added a check');
select is(public.incident_get((select id from t_inc))->>'status', 'closed', 'closed with outcome and review');
select throws_ok(format($$select public.incident_add_event(%s, 'note', 'late')$$, (select id from t_inc)), 'P0001', null, 'a closed record takes no more entries');
reset role;
select ok(exists (select 1 from public.audit_log where action = 'incident_opened'), 'opening is in the audit log');
select ok(not exists (select 1 from public.audit_log where target like '%worrying%'), 'the audit log never holds the content');
select throws_ok($$update public.incident_events set note = 'changed'$$, '42501', null, 'timeline entries cannot be edited');

-- ---------- escalations list: urgent first ----------
select tests.as_user('51');
select public.incident_open('manual', null, 1, 'Copy of a fake rude post', 'Level one');
select public.incident_open('manual', null, 2, 'Copy of a fake bullying post', 'Level two');
select is((select level from public.escalations_list() limit 1), 2::smallint, 'highest level first');
select ok((select count(*) from public.escalations_list()) = 2, 'closed incidents are not on the list');

-- ---------- Call the Operator ----------
select tests.as_user('41');
select public.council_call_operator();
select throws_ok($$select public.council_call_operator()$$, 'P0001', null, 'a second call within five minutes is refused');
select tests.as_user('31');
select throws_ok($$select public.council_call_operator()$$, '42501', null, 'a student cannot raise the alert');
reset role;
select is((select count(*)::int from public.staff_notices where kind = 'urgent_call'), 2, 'both adults get an in-app notice');
select is((select count(*)::int from public.staff_mail_queue where template = 'urgent_alert'), 2, 'both adults get an email queued');
select tests.as_user('51');
select ok((select count(*) from public.escalations_list() where source = 'council_call') = 1, 'the call is on the escalations list');

-- ---------- contact sheet ----------
select tests.as_user('51');
select ok((select count(*) from public.contact_sheet() where kind = 'childline' and value = '1098') = 1, 'Childline 1098 is on the sheet');
select public.contact_sheet_set('police', 'Local police', '100');
select is((select value from public.contact_sheet() where kind = 'police'), '100', 'the Operator edits an entry');
select throws_ok($$select public.contact_sheet_set('childline', 'Childline', 'x')$$, '22023', null, 'bad number refused');
select tests.as_user('41');
select throws_ok($$select * from public.contact_sheet()$$, '42501', null, 'council cannot read the sheet');

-- ---------- maintenance switch ----------
select tests.as_user('51');
select throws_ok($$select public.maintenance_set(true, 'short')$$, 'P0001', null, 'a reason is required');
select tests.as_user('41');
select throws_ok($$select public.maintenance_set(true, 'Suspected data leak, containing it')$$, '42501', null, 'council cannot switch maintenance');
reset role;
insert into auth.sessions (id, user_id) values (tests.u('e1'), tests.u('31')), (tests.u('e2'), tests.u('41'));
select tests.as_user('51');
select is(public.maintenance_on(), false, 'off at the start');
select public.maintenance_set(true, 'Suspected data leak, containing it');
reset role;
select is((select count(*)::int from auth.sessions where user_id in (tests.u('31'), tests.u('41'))), 0, 'switching on ends every other session');
select tests.as_user('51');
select is(public.maintenance_on(), true, 'on after the switch');
select tests.as_user('31');
select is(public.me_active(), false, 'a student is not active during maintenance');
select tests.as_user('41');
select is(public.me_active(), false, 'council is not active during maintenance');
select tests.as_user('51');
select is(public.me_active(), true, 'the operator can still work');
select tests.as_user('52');
select is(public.me_active(), true, 'the deputy can still work');
reset role;
select ok(exists (select 1 from public.audit_log where action = 'maintenance_on'), 'the switch is in the audit log');
select tests.as_user('51');
select public.maintenance_set(false, 'All clear, keys rotated');
select tests.as_user('31');
select is(public.me_active(), true, 'back to normal when switched off');
reset role;
set local role anon;
select lives_ok($$select public.maintenance_on()$$, 'anyone may ask if the site is in maintenance');
reset role;

select * from finish();
rollback;
