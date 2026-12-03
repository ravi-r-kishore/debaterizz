-- T-093a pgTAP: Operator Today screen data, away mode, heartbeats, admin access log, key rotation.
-- Seat holders with the authenticator only. Fake data only.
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
  case when x = '71' then 'pending' else 'active' end::public.profile_status, 'Person ' || x,
  case when x = '31' then 10 end
from unnest(array['31','41','51','52','71']) as x;
insert into public.staff_seats (profile_id, seat) values (tests.u('51'), 'operator'), (tests.u('52'), 'deputy');

-- who may open it
select tests.as_user('31');
select throws_ok($$select public.operator_today()$$, '42501', null, 'student cannot open Today');
select tests.as_user('41');
select throws_ok($$select public.operator_today()$$, '42501', null, 'council cannot open the operator Today');
select tests.as_user('51', 'aal1');
select throws_ok($$select public.operator_today()$$, '42501', null, 'operator without the authenticator cannot');
select tests.as_user('51');
select lives_ok($$select public.operator_today()$$, 'operator opens Today');
select is((public.operator_today()->>'pending_families')::int, 1, 'one pending parent counted');
select ok((public.operator_today()->'health'->>'db_bytes')::bigint > 0, 'health strip carries the database size');
select ok(public.operator_today()->'health'->'last_backup' = 'null'::jsonb, 'no backup heartbeat yet');
select tests.as_user('52');
select lives_ok($$select public.operator_today()$$, 'deputy opens Today');

-- away mode: operator away tells the deputy, once
select tests.as_user('51');
select throws_ok($$select public.operator_set_away(current_date - 1)$$, '22023', null, 'a past date is refused');
select throws_ok($$select public.operator_set_away(current_date + 200)$$, '22023', null, 'too far ahead is refused');
select lives_ok($$select public.operator_set_away(current_date + 5)$$, 'away until a date');
select is((public.operator_today()->'away'->>'me')::date, current_date + 5, 'Today shows my away date');
select lives_ok($$select public.operator_set_away(current_date + 5)$$, 'setting the same date again is harmless');
select tests.as_user('52');
select is((select count(*)::int from public.my_staff_notices() where body like '%away%'), 1, 'the deputy has one away notice');
select is((public.operator_today()->'away'->>'other')::date, current_date + 5, 'the deputy sees the operator is away');
select tests.as_user('51');
select lives_ok($$select public.operator_set_away(null)$$, 'back from away');
select tests.as_user('31');
select throws_ok($$select public.operator_set_away(current_date + 1)$$, '42501', null, 'student cannot set away');

-- heartbeats: only the scheduled job writes them
select tests.as_user('51');
select throws_ok($$select public.record_heartbeat('backup')$$, '42501', null, 'operator cannot fake a heartbeat');
reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
set local role service_role;
select lives_ok($$select public.record_heartbeat('backup')$$, 'the job records a backup');
select lives_ok($$select public.record_heartbeat('keepalive')$$, 'the job records a keep-alive');
select throws_ok($$select public.record_heartbeat('other')$$, '22023', null, 'unknown kind refused');
select tests.as_user('51');
select ok(public.operator_today()->'health'->>'last_backup' is not null, 'Today now shows the backup time');

-- admin access log
select tests.as_user('51');
select throws_ok($$select public.record_admin_access(current_date, 'Supabase dashboard', '', 'x')$$, 'P0001', null, 'no reason, no entry');
select lives_ok($$select public.record_admin_access(current_date, 'Supabase dashboard', 'Applied a reviewed migration', 'Added table x')$$, 'entry recorded');
select is((select count(*)::int from public.admin_access_list()), 1, 'entry listed');
select ok(exists (select 1 from public.audit_log where action = 'admin_access_recorded'), 'recording is logged');
select throws_ok($$update public.breakglass_log set reason = 'edited'$$, null, null, 'entries cannot be edited');
select tests.as_user('41');
select throws_ok($$select * from public.admin_access_list()$$, '42501', null, 'council cannot read the access log');
select throws_ok($$select public.record_admin_access(current_date, 'x', 'long enough reason here', 'y')$$, '42501', null, 'council cannot write it');

-- key rotation checklist
select tests.as_user('52');
select ok((select count(*) from public.key_rotation_list()) >= 4, 'the checklist lists each service');
select lives_ok($$select public.mark_key_rotated('supabase_service_key', current_date)$$, 'mark rotated');
select is((select last_rotated from public.key_rotation_list() where service = 'supabase_service_key'), current_date, 'date saved');
select throws_ok($$select public.mark_key_rotated('nonsense', current_date)$$, 'P0002', null, 'unknown service refused');
select throws_ok($$select public.mark_key_rotated('supabase_service_key', current_date + 3)$$, '22023', null, 'future date refused');
select ok(exists (select 1 from public.audit_log where action = 'key_rotated'), 'rotation is logged');
select tests.as_user('31');
select throws_ok($$select * from public.key_rotation_list()$$, '42501', null, 'student cannot read the checklist');

-- weekly summary: seat holder or job only, counts only
select tests.as_user('31');
select throws_ok($$select public.weekly_operator_summary()$$, '42501', null, 'student cannot read the summary');
select tests.as_user('51');
select ok(public.weekly_operator_summary() ? 'council' and public.weekly_operator_summary() ? 'today', 'summary has the council and today parts');

select * from finish();
rollback;
