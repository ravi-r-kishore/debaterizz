-- T-100 pgTAP: metrics_run fills metrics_daily with totals only; counts under 5 are never stored;
-- Insights reads only metrics_daily; nothing in the path carries a user id. Fake data only.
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

delete from public.metrics_daily;
delete from public.results;
delete from public.debates;
delete from public.motions;
delete from public.families;
delete from public.profiles;
delete from auth.users;

-- 6 junior students (ids 11-16), 3 senior students (21-23), 1 council (51), 1 operator (61)
insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at)
select tests.u(x), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', x || '@example.invalid', now()
from unnest(array['11','12','13','14','15','16','21','22','23','51','61']) as x;
insert into public.profiles (id, role, status, display_name, grade, band)
select tests.u(x),
  case when x = '51' then 'council' when x = '61' then 'operator' else 'student' end::public.user_role,
  'active', 'Person ' || x,
  case when x like '1%' then 7 when x like '2%' then 10 else null end,
  case when x like '1%' then 'junior' when x like '2%' then 'senior' else null end::public.age_band
from unnest(array['11','12','13','14','15','16','21','22','23','51','61']) as x;

-- one debate with two speakers; a 2nd debate with the same first speaker (so one returner)
insert into public.motions (id, text, status) values
  (tests.u('a1'), 'This house approves fake motions', 'approved'),
  (tests.u('a2'), 'This house rejects fake motions', 'rejected');
insert into public.debates (id, motion_id, starts_at, status) values
  (tests.u('b1'), tests.u('a1'), now() - interval '2 days', 'finished'),
  (tests.u('b2'), tests.u('a1'), now() - interval '1 day', 'finished');
insert into public.debate_roles (debate_id, user_id, role, side, position) values
  (tests.u('b1'), tests.u('11'), 'speaker', 'prop', 1),
  (tests.u('b1'), tests.u('12'), 'speaker', 'opp', 1),
  (tests.u('b2'), tests.u('11'), 'speaker', 'prop', 1);

-- the job is for the service role only
select tests.as_user('61');
select throws_ok($$select public.metrics_run(current_date)$$, '42501', null, 'the operator cannot run the job by hand');
reset role;
select tests.as_user('11');
select throws_ok($$select public.metrics_run(current_date)$$, '42501', null, 'a student cannot run the job');
reset role;
set local role anon;
select throws_ok($$select public.metrics_run(current_date)$$, '42501', null, 'anon cannot run the job');
reset role;

select set_config('request.jwt.claims', json_build_object('role', 'service_role')::text, true);
select ok(public.metrics_run(current_date) > 0, 'job writes rows');

-- totals, and the under-5 rule
select is((select value from public.metrics_daily where date = current_date and metric = 'students_registered' and band = 'junior'),
  6::bigint, 'six junior students: shown');
select is((select small from public.metrics_daily where date = current_date and metric = 'students_registered' and band = 'junior'),
  false, 'six is not small');
select is((select value from public.metrics_daily where date = current_date and metric = 'students_registered' and band = 'senior'),
  0::bigint, 'three senior students: the real number is not stored');
select is((select small from public.metrics_daily where date = current_date and metric = 'students_registered' and band = 'senior'),
  true, 'three is flagged small');
select is((select count(*)::int from public.metrics_daily where value between 1 and 4 and not small), 0,
  'no stored value from 1 to 4 unless flagged small, and flagged ones are stored as 0');
select is((select count(*)::int from public.metrics_daily where small and value <> 0), 0, 'small rows hold 0');
select is((select small from public.metrics_daily where date = current_date and metric = 'students_returned'), true,
  'one returner is hidden');
select is((select value from public.metrics_daily where date = current_date and metric = 'motions_rejected'), 0::bigint,
  'one rejected motion is hidden');

-- idempotent
create temp table before_run as select count(*) n from public.metrics_daily;
select public.metrics_run(current_date);
select is((select count(*)::int from public.metrics_daily), (select n::int from before_run), 'second run adds no rows');

-- no user id anywhere in the path
select is((select count(*)::int from information_schema.columns
  where table_schema = 'public' and table_name = 'metrics_daily'
    and (column_name ~* '(user|person|profile|actor|author|email|name)' or data_type = 'uuid')), 0,
  'metrics_daily has no column that can hold a person');
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  cross join lateral unnest(coalesce(p.proargnames, '{}')) as a(n)
  where n.nspname = 'public' and p.proname = 'insights_read' and a.n ~* '(user|person|profile|actor|author|email|name)'), 0,
  'insights_read exposes no person column');

-- who can read the Insights page
select tests.as_user('51');
select ok((select count(*) from public.insights_read()) > 0, 'council reads Insights');
select is((select count(*)::int from public.insights_read() where small and value is not null), 0, 'small values come back empty');
reset role;
select tests.as_user('61');
select ok((select count(*) from public.insights_read()) > 0, 'operator reads Insights');
reset role;
select tests.as_user('11');
select throws_ok($$select * from public.insights_read()$$, '42501', null, 'a student cannot read Insights');
reset role;
set local role anon;
select throws_ok($$select * from public.insights_read()$$, '42501', null, 'anon cannot read Insights');
reset role;

select * from finish();
rollback;
