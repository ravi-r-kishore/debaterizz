-- T-046b pgTAP: council Today screen, cover and the 5-day escalation (mocked clock).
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
    where id = tests.u(t) and role = 'council' on conflict do nothing;
  perform set_config('request.jwt.claims', json_build_object('sub', tests.u(t), 'role', 'authenticated', 'aal', aal)::text, true);
  perform set_config('request.jwt.claim.sub', tests.u(t)::text, true);
  execute 'set local role authenticated';
end $$;
grant execute on all functions in schema tests to public;

delete from public.results;
delete from public.debates;
delete from public.dossiers;
delete from public.motions;
delete from public.resources;
delete from public.blog_posts;
delete from public.consents;
delete from public.families;
delete from public.profiles;
delete from auth.users;

insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at)
select tests.u(x), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', x || '@example.invalid', now()
from unnest(array['a1','a2','d1','d2','e1']) as x;
insert into public.profiles (id, role, status, display_name, grade) values
  (tests.u('a1'), 'operator', 'active', 'Operator', null),
  (tests.u('a2'), 'operator', 'active', 'Deputy', null),
  (tests.u('d1'), 'council', 'active', 'Council One', 11),
  (tests.u('d2'), 'council', 'active', 'Council Two', 12),
  (tests.u('e1'), 'student', 'active', 'Student One', 9);

insert into public.motions (id, text, status, submitted_by) values
  ('00000000-0000-0000-0000-00000000a001', 'This house would ban homework', 'draft', tests.u('e1')),
  ('00000000-0000-0000-0000-00000000a002', 'This house would ban exams', 'draft', tests.u('e1')),
  ('00000000-0000-0000-0000-00000000a003', 'This house would pay students', 'draft', tests.u('e1'));
select tests.as_user('e1');
select public.submit_for_review('motion', '00000000-0000-0000-0000-00000000a001');
select public.submit_for_review('motion', '00000000-0000-0000-0000-00000000a002');
select public.submit_for_review('motion', '00000000-0000-0000-0000-00000000a003');
reset role;
update public.review_items set submitted_at = now() - interval '6 days' where item_id = '00000000-0000-0000-0000-00000000a001';
update public.review_items set submitted_at = now() - interval '6 days' where item_id = '00000000-0000-0000-0000-00000000a002';
update public.review_items set submitted_at = now() - interval '1 hour' where item_id = '00000000-0000-0000-0000-00000000a003';

-- other cards: one open report, one debate in 3 days with no roster, one debate with a roster,
-- one invite expiring in 2 days, one expiring in 10 days
insert into public.reports (item_type, item_id, reporter_id, reason) values ('dossier_link', gen_random_uuid(), tests.u('e1'), 'x');
insert into public.debates (id, starts_at) values
  ('00000000-0000-0000-0000-00000000c001', now() + interval '3 days'),
  ('00000000-0000-0000-0000-00000000c002', now() + interval '4 days'),
  ('00000000-0000-0000-0000-00000000c003', now() + interval '20 days');
insert into public.debate_roles (debate_id, user_id, role) values ('00000000-0000-0000-0000-00000000c002', tests.u('e1'), 'speaker');
insert into public.invites (code, issued_by, expires_at) values
  ('SOON0001', tests.u('d1'), now() + interval '2 days'),
  ('LATER001', tests.u('d1'), now() + interval '10 days');

-- Today
select tests.as_user('e1');
select throws_ok($$select public.council_today()$$, '42501', null, 'a student cannot open Today');
select tests.as_user('d1', 'aal1');
select throws_ok($$select public.council_today()$$, '42501', null, 'Today needs the authenticator app');
select tests.as_user('d1');
select is((public.council_today() ->> 'queue_count')::int, 3, 'three items waiting');
select is((public.council_today() ->> 'overdue_count')::int, 2, 'two are over 5 days');
select ok((public.council_today() ->> 'oldest_hours')::int >= 143, 'oldest age in hours');
select is((public.council_today() ->> 'reports_open')::int, 1, 'one open report');
select is((public.council_today() ->> 'debates_need_roster')::int, 1, 'one debate this week needs a roster');
select is((public.council_today() ->> 'codes_expiring')::int, 1, 'one code expires within 3 days');
select is(jsonb_array_length(public.council_today() -> 'active_members'), 2, 'two council members on cover now');

-- away
select lives_ok($$select public.council_set_away(current_date + 3)$$, 'd1 marks themselves away');
select is(jsonb_array_length(public.council_today() -> 'active_members'), 1, 'away members drop off the active list');
select is(jsonb_array_length(public.council_today() -> 'away_members'), 1, 'and show on the away list');
select throws_ok($$select public.council_set_away(current_date - 1)$$, '22023', null, 'a date in the past is refused');
select throws_ok($$select public.council_set_away(current_date + 200)$$, '22023', null, 'too far ahead is refused');
select lives_ok($$select public.council_set_away(null)$$, 'back from away');
select is(jsonb_array_length(public.council_today() -> 'active_members'), 2, 'active again');

-- my decisions
select tests.as_user('d2');
select public.review_decide((select id from public.review_items where item_id = '00000000-0000-0000-0000-00000000a003'), 'approve', null);
select is((select count(*)::int from public.council_my_decisions()), 1, 'd2 sees their own decision');
select tests.as_user('d1');
select is((select count(*)::int from public.council_my_decisions()), 0, 'd1 does not see d2''s decisions');
reset role;
update public.review_items set decided_at = now() - interval '31 days' where item_id = '00000000-0000-0000-0000-00000000a003';
select tests.as_user('d2');
select is((select count(*)::int from public.council_my_decisions()), 0, 'only the last 30 days');

-- overdue escalation with a mocked clock
select tests.as_user('d1');
select throws_ok($$select public.flag_overdue_reviews(now())$$, '42501', null, 'council cannot run the escalation');
select tests.as_user('a1');
select is(public.flag_overdue_reviews(now() - interval '3 days'), 0, 'three days ago nothing was 5 days old');
select is(public.flag_overdue_reviews(now()), 4, 'two overdue items to two operators = four notices');
select is(public.flag_overdue_reviews(now()), 0, 'running it again adds nothing');
select is((select count(*)::int from public.my_staff_notices()), 2, 'the operator sees two notices');
select is((select count(*)::int from public.my_staff_notices() where body ~* 'homework|exams'), 0, 'notices carry no item text');
select lives_ok($$select public.mark_staff_notices_read()$$, 'mark read');
select is((select count(*)::int from public.my_staff_notices() where not is_read), 0, 'all read');
select tests.as_user('d1');
select throws_ok($$select * from public.my_staff_notices()$$, '42501', null, 'council cannot read the operator''s notices');

-- a claimed item is not flagged
reset role;
update public.review_items set submitted_at = now() - interval '9 days', claimed_by = tests.u('d1'), claimed_until = now() + interval '20 minutes'
  where item_id = '00000000-0000-0000-0000-00000000a002';
delete from public.staff_notices;
select tests.as_user('a1');
select is(public.flag_overdue_reviews(now()), 2, 'only the unclaimed overdue item is flagged (two operators)');

select * from finish();
rollback;
