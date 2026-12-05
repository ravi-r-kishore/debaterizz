-- T-091 pgTAP: the report button. submit_report is the only way to report; it checks who, what and how often.
-- Two different reporters hide a published item until the council looks. Safety categories go straight
-- to the operator. The operator can read the inbox and notes. Fake data only.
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

delete from public.reports;
delete from public.debates;
delete from public.motions;
delete from public.families;
delete from public.profiles;
delete from auth.users;

-- 31 author; 32, 33, 34 students who report; 41 mentor; 51 council; 61 operator; 71 parent
insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at)
select tests.u(x), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', x || '@example.invalid', now()
from unnest(array['31','32','33','34','41','51','61','71']) as x;
insert into public.profiles (id, role, status, display_name, grade)
select tests.u(x),
  case when x = '41' then 'mentor' when x = '51' then 'council' when x = '61' then 'operator' when x = '71' then 'parent' else 'student' end::public.user_role,
  'active', 'Person ' || x, case when x in ('41','51','61','71') then null else 10 end
from unnest(array['31','32','33','34','41','51','61','71']) as x;

insert into public.motions (id, text, status, submitted_by) values
  (tests.u('a1'), 'This house approves the first fake motion', 'approved', tests.u('31')),
  (tests.u('a2'), 'This house approves the second fake motion', 'approved', tests.u('31')),
  (tests.u('a3'), 'This house is a draft fake motion', 'draft', tests.u('31'));
insert into public.debates (id, motion_id, starts_at, status) values (tests.u('b1'), tests.u('a1'), now(), 'live');
insert into public.chat_messages (id, debate_id, user_id, text) values (tests.u('c1'), tests.u('b1'), tests.u('31'), 'fake chat line');

-- who and what
select tests.as_user('32');
select lives_ok($$select public.submit_report('motion', '00000000-0000-0000-0000-0000000000a1', 'rude', 'seems unkind')$$, 'a student can report a published motion');
select throws_ok($$select public.submit_report('motion', '00000000-0000-0000-0000-0000000000a1', 'rude', 'again')$$, 'P0001', null, 'the same person cannot report the same item twice');
select throws_ok($$select public.submit_report('motion', '00000000-0000-0000-0000-0000000000a3', 'rude', null)$$, 'P0002', null, 'a draft cannot be reported (nobody else can see it)');
select throws_ok($$select public.submit_report('profile', '00000000-0000-0000-0000-000000000031', 'rude', null)$$, '22023', null, 'unknown item types are refused');
select throws_ok($$select public.submit_report('motion', '00000000-0000-0000-0000-0000000000a2', 'banana', null)$$, '22023', null, 'unknown categories are refused');
select throws_ok($$select public.submit_report('motion', '00000000-0000-0000-0000-0000000000a2', 'rude', repeat('x', 501))$$, '22023', null, 'a reason over 500 characters is refused');
select throws_ok($$select public.submit_report('motion', '00000000-0000-0000-0000-0000000000ff', 'rude', null)$$, 'P0002', null, 'an item that does not exist is refused');
select tests.as_user('31');
select throws_ok($$select public.submit_report('motion', '00000000-0000-0000-0000-0000000000a2', 'rude', null)$$, '42501', null, 'you cannot report your own item');
select throws_ok($$insert into public.reports (item_type, item_id, reporter_id) values ('motion', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-000000000031')$$, '42501', null, 'a direct insert into reports is no longer allowed');
reset role;
set local role anon;
select throws_ok($$select public.submit_report('motion', '00000000-0000-0000-0000-0000000000a2', 'rude', null)$$, '42501', null, 'anon cannot report');
reset role;
select tests.as_user('41');
select lives_ok($$select public.submit_report('chat_message', '00000000-0000-0000-0000-0000000000c1', 'spam', null)$$, 'a mentor can report a chat message');
select tests.as_user('71');
select lives_ok($$select public.submit_report('motion', '00000000-0000-0000-0000-0000000000a2', 'off_topic', null)$$, 'a parent can report too');

-- one report does not hide; two different reporters do
reset role;
select is((select status::text from public.motions where id = tests.u('a2')), 'approved', 'one report leaves the item up');
select is((select blocked from public.chat_messages where id = tests.u('c1')), false, 'one report does not block a chat line');
select tests.as_user('33');
select public.submit_report('motion', '00000000-0000-0000-0000-0000000000a1', 'rude', null);
reset role;
select is((select status::text from public.motions where id = tests.u('a1')), 'hidden', 'a second reporter hides the motion pending review');
select is((select count(*)::int from public.report_actions where action = 'auto_hide' and item_id = tests.u('a1') and actor is null), 1, 'the auto hide is recorded once, with no person as actor');
select tests.as_user('34');
select throws_ok($$select public.submit_report('motion', '00000000-0000-0000-0000-0000000000a1', 'rude', null)$$, 'P0002', null, 'a hidden item cannot be reported again');
select public.submit_report('chat_message', '00000000-0000-0000-0000-0000000000c1', 'spam', null);
reset role;
select is((select blocked from public.chat_messages where id = tests.u('c1')), true, 'two reporters block the chat line');

-- safety categories go straight to the operator, even from one reporter
select tests.as_user('34');
select public.submit_report('motion', '00000000-0000-0000-0000-0000000000a2', 'self_harm', 'worrying words');
reset role;
select is((select count(*)::int from public.staff_notices where kind = 'escalated_report' and to_profile = tests.u('61')), 1, 'the operator is told about a safety report at once');
select ok(not exists (select 1 from public.staff_notices where body ilike '%worrying%'), 'the notice carries no report text');

-- the reporter thank-you shows only "looked at"
select tests.as_user('32');
select is((select count(*)::int from public.my_reports()), 1, 'a reporter sees their own reports');

-- rate limit: ten an hour
reset role;
insert into public.motions (id, text, status, submitted_by)
select ('10000000-0000-0000-0000-0000000000' || lpad(i::text, 2, '0'))::uuid, 'This house approves fake motion number ' || i, 'approved', tests.u('31')
from generate_series(1, 12) as i;
select tests.as_user('32');
select lives_ok(format($$select public.submit_report('motion', %L, 'spam', null)$$, '10000000-0000-0000-0000-0000000000' || lpad(i::text, 2, '0')), 'report ' || i || ' goes through')
from generate_series(1, 9) as i;
select throws_ok($$select public.submit_report('motion', '10000000-0000-0000-0000-000000000010', 'spam', null)$$, 'P0001', null, 'the eleventh report in an hour is refused');

-- council: a dismissal of every open report puts an auto-hidden item back
select tests.as_user('51');
select ok((select count(*)::int from public.reports_inbox(null) where item_type = 'motion') >= 2, 'the council sees the reports');
select public.report_dismiss(id, 'Looks fine to me') from public.reports where item_id = tests.u('a1');
reset role;
select is((select status::text from public.motions where id = tests.u('a1')), 'approved', 'when every report on an auto-hidden item is dismissed, it comes back');
select is((select reviewed_outcome from public.report_actions where action = 'auto_hide' and item_id = tests.u('a1')), 'restored', 'and the auto hide is marked restored');

-- operator reads the inbox and notes; a student still cannot
select tests.as_user('61');
select ok((select count(*)::int from public.reports_inbox(null)) >= 2, 'the operator can read the inbox');
select ok((select bool_and(reporter_name is not null) from public.reports_inbox(null)), 'UX review: the operator sees who reported');
select tests.as_user('32');
select throws_ok($$select * from public.reports_inbox(null)$$, '42501', null, 'a student cannot read the inbox');

select * from finish();
rollback;
