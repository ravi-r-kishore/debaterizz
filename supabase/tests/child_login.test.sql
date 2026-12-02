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

select * from finish();
rollback;
