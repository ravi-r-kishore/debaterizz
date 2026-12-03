-- T-023 pgTAP: the failed-login log is service-role only and counts per username.
begin;
select no_plan();

set local role authenticated;
select throws_ok($$select public.child_login_record_failure('x')$$, '42501', null, 'authenticated cannot record');
select throws_ok($$select public.child_login_recent_failures('x')$$, '42501', null, 'authenticated cannot read counts');
select throws_ok($$select count(*) from public.child_login_failures$$, '42501', null, 'authenticated cannot read the table');
set local role anon;
select throws_ok($$select public.child_login_clear_failures('x')$$, '42501', null, 'anon cannot clear');

reset role;
set local role service_role;
select lives_ok($$select public.child_login_record_failure('kid_one')$$, 'service role records');
select public.child_login_record_failure('kid_one');
select public.child_login_record_failure('kid_two');
select is(public.child_login_recent_failures('kid_one'), 2, 'counts per username');
select is(public.child_login_recent_failures('never_existed'), 0, 'unknown name has zero');
select public.child_login_clear_failures('kid_one');
select is(public.child_login_recent_failures('kid_one'), 0, 'cleared');
reset role;

-- failures older than 15 minutes do not count
insert into public.child_login_failures (username, at) values ('kid_old', now() - interval '16 minutes');
set local role service_role;
select is(public.child_login_recent_failures('kid_old'), 0, 'old failures expire');
reset role;

-- the 15-minute window: 6 fresh failures count as 6 (the lock number); once they are 16 minutes old, the lock is gone
insert into public.child_login_failures (username, at)
  select 'kid_lock', now() - interval '1 minute' from generate_series(1, 6);
set local role service_role;
select is(public.child_login_recent_failures('kid_lock'), 6, 'six fresh failures reach the lock number');
reset role;
update public.child_login_failures set at = now() - interval '16 minutes' where username = 'kid_lock';
set local role service_role;
select is(public.child_login_recent_failures('kid_lock'), 0, 'unlocks once the failures are 15 minutes old');
reset role;
-- a failure just inside the window still counts, one just outside does not
insert into public.child_login_failures (username, at) values
  ('kid_edge', now() - interval '14 minutes 50 seconds'), ('kid_edge', now() - interval '15 minutes 10 seconds');
set local role service_role;
select is(public.child_login_recent_failures('kid_edge'), 1, 'window edge is 15 minutes');
-- the table keeps no address or other personal column
reset role;
select is(
  (select array_agg(column_name::text order by column_name) from information_schema.columns
   where table_schema = 'public' and table_name = 'child_login_failures'),
  array['at','id','username'], 'failure log holds only username and time');

select * from finish();
rollback;
