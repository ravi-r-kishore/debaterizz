-- T-046e pgTAP: council tools. Bounded settings, word filter and blocked domains (adds by council,
-- removals by the operator), student directory without identifying details, recommend a student,
-- "Ask the operator", weekly summary, end of council service. Fake data only.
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
create function tests.try(q text) returns text language plpgsql as $$
declare n int;
begin
  execute q;
  get diagnostics n = row_count;
  return case when n = 0 then 'no rows' else 'changed ' || n end;
exception when others then
  return 'refused';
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
from unnest(array['d1','d2','a1','e1','e2']) as x;
insert into public.profiles (id, role, status, display_name, grade, band, school_text) values
  (tests.u('d1'), 'council', 'active', 'Council One', 11, 'senior', 'Fake School'),
  (tests.u('d2'), 'council', 'active', 'Council Two', 12, 'senior', null),
  (tests.u('a1'), 'operator', 'active', 'Operator One', null, null, null),
  (tests.u('e1'), 'student', 'active', 'Student One', 9, 'senior', 'Fake School'),
  (tests.u('e2'), 'student', 'active', 'Student Two', 7, 'junior', null);
insert into public.motions (id, text, status, submitted_by) values
  ('00000000-0000-0000-0000-00000000a001', 'This house would ban homework', 'approved', tests.u('e1'));
insert into public.debates (id, motion_id, starts_at, meet_link, status) values
  ('00000000-0000-0000-0000-00000000d001', '00000000-0000-0000-0000-00000000a001', now(), 'https://meet.example.invalid/one', 'finished');
insert into public.debate_roles (debate_id, user_id, role, side, position) values
  ('00000000-0000-0000-0000-00000000d001', tests.u('e1'), 'speaker', 'prop', 1);
insert into public.badges (id, name, description) values ('fake-badge', 'First speech', 'Fake badge');
insert into public.user_badges (user_id, badge_id) values (tests.u('e1'), 'fake-badge');

-- 1. Bounded settings
select tests.as_user('e1');
select throws_ok($$select public.council_set_setting('chat_slow_mode_seconds', '10')$$, '42501', null, 'a student cannot change settings');
select tests.as_user('d1', 'aal1');
select throws_ok($$select public.council_set_setting('chat_slow_mode_seconds', '10')$$, '42501', null, 'council without the authenticator app cannot change settings');
select tests.as_user('d1');
select lives_ok($$select public.council_set_setting('chat_slow_mode_seconds', '10')$$, 'slow mode 10 seconds is fine');
select lives_ok($$select public.council_set_setting('chat_slow_mode_seconds', '0')$$, 'slow mode off is fine');
select throws_ok($$select public.council_set_setting('chat_slow_mode_seconds', '3')$$, '22023', null, 'slow mode below 5 seconds is refused');
select throws_ok($$select public.council_set_setting('chat_slow_mode_seconds', '90')$$, '22023', null, 'slow mode above 60 seconds is refused');
select throws_ok($$select public.council_set_setting('chat_slow_mode_seconds', '"fast"')$$, '22023', null, 'a non-number is refused');
select lives_ok($$select public.council_set_setting('xp_speak', '25')$$, 'an XP value inside its limits is fine');
select throws_ok($$select public.council_set_setting('xp_speak', '500')$$, '22023', null, 'an XP value above its limit is refused');
select throws_ok($$select public.council_set_setting('xp_speak', '-1')$$, '22023', null, 'a negative XP value is refused');
select throws_ok($$select public.council_set_setting('require_parent_consent', 'false')$$, '22023', null, 'a key that is not on the list is refused');
select is((select (value #>> '{}')::int from public.settings where key = 'xp_speak'), 25, 'the value is stored');
select is((select count(*)::int from public.council_settings()), (select count(*)::int from public.council_setting_bounds), 'the council reads every adjustable setting');
select ok(tests.try($$update public.settings set value = '999' where key = 'xp_speak'$$) in ('no rows', 'refused'), 'settings cannot be changed directly by the council');
select is((select (value #>> '{}')::int from public.settings where key = 'xp_speak'), 25, 'and the value is unchanged');

-- 2. Word filter and blocked domains
select lives_ok($$select public.council_filter_add('Badword')$$, 'the council adds a filter word');
select is((select count(*)::int from public.council_filter_list() where word = 'badword'), 1, 'words are stored in lower case');
select throws_ok($$select public.council_filter_add('x')$$, '22023', null, 'a one-letter word is refused');
select throws_ok($$select public.council_filter_add('has;semicolon')$$, '22023', null, 'odd characters are refused');
select throws_ok($$select public.operator_filter_remove('badword')$$, '42501', null, 'council cannot remove a filter word');
select is((select count(*)::int from public.council_filter_list()), 1, 'the word is still there');
select lives_ok($$insert into public.blocked_domains (domain, added_by) values ('bad.example', tests.u('d1'))$$, 'the council adds a blocked domain');
select ok(tests.try($$delete from public.blocked_domains where domain = 'bad.example'$$) in ('no rows', 'refused'), 'council cannot remove a blocked domain');
select is((select count(*)::int from public.blocked_domains where domain = 'bad.example'), 1, 'and the domain is still blocked');
select tests.as_user('a1');
select lives_ok($$select public.operator_filter_remove('badword')$$, 'the operator removes a filter word');
select is((select count(*)::int from public.council_filter_list()), 0, 'the word is gone');
select tests.as_user('e1');
select throws_ok($$select * from public.council_filter_list()$$, '42501', null, 'students cannot read the filter list');
select throws_ok($$select * from public.word_filter$$, '42501', null, 'nor the table');

-- 3. Student directory
select tests.as_user('d1');
select is((select count(*)::int from public.council_student_directory(null)), 2, 'the directory lists the students');
select is((select count(*)::int from public.council_student_directory('one')), 1, 'the directory searches by display name');
select is((select count(*)::int from public.council_student_directory('%')), 0, 'a lone % does not match everyone');
select is((select debates_taken_part from public.council_student_directory('Student One')), 1, 'debates taken part in');
select is((select roles from public.council_student_directory('Student One')), array['speaker'], 'role history');
select is((select badges from public.council_student_directory('Student One')), array['First speech'], 'badges');
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'council_student_directory'
    and pg_get_function_result(p.oid) ~* '(email|user_?name|parent|photo|phone|school|contact|real|auth)'), 0,
  'the directory returns no identifying columns');
select tests.as_user('e2');
select throws_ok($$select * from public.council_student_directory(null)$$, '42501', null, 'a student cannot open the directory');

-- 4. Recommend a student for the council
select tests.as_user('d1');
select lives_ok($$select public.council_recommend_student(tests.u('e1'), 'Reviews carefully and kindly.')$$, 'recommend a student');
select throws_ok($$select public.council_recommend_student(tests.u('e1'), 'again')$$, 'P0001', null, 'a second open recommendation is refused');
select throws_ok($$select public.council_recommend_student(tests.u('d2'), 'already council')$$, '22023', null, 'only students can be recommended');
select throws_ok($$select public.council_recommend_student(tests.u('e2'), '')$$, '22023', null, 'a note is needed');
select ok(tests.try($$update public.profiles set role = 'council' where id = tests.u('e2')$$) in ('no rows', 'refused'), 'council cannot make anyone council');
select is((select role::text from public.profiles where id = tests.u('e1')), 'student', 'the student is still a student');
select tests.as_user('a1');
select is((select count(*)::int from public.council_recommendations_open()), 1, 'the operator sees the recommendation');
select tests.as_user('d1');
select throws_ok($$select * from public.council_recommendations_open()$$, '42501', null, 'council cannot read the recommendations list');

-- 5. Ask the operator
select lives_ok($$select public.ask_operator('suspend', tests.u('e1'), 'Please look at this account.')$$, 'ask the operator');
select throws_ok($$select public.ask_operator('delete_everything', null, 'x')$$, '22023', null, 'unknown request kinds are refused');
select throws_ok($$select public.ask_operator('data_request', null, '')$$, '22023', null, 'a note is needed');
select throws_ok($$select * from public.operator_requests$$, '42501', null, 'the council cannot read the requests table directly');
select is((select count(*)::int from public.my_operator_requests()), 1, 'the member sees their own requests');
select is((select status from public.my_operator_requests() limit 1), 'open', 'and that it is open');
select is((select status::text from public.profiles where id = tests.u('e1')), 'active', 'asking does not suspend anyone');
select tests.as_user('a1');
select is((select count(*)::int from public.operator_requests_open()), 1, 'the operator sees the request');
select lives_ok($$select public.operator_request_close((select id from public.operator_requests_open() limit 1), 'Done offline.')$$, 'the operator closes it');
select is((select count(*)::int from public.operator_requests_open()), 0, 'closed requests leave the list');
select tests.as_user('d2');
select throws_ok($$select public.operator_request_close(1, 'x')$$, '42501', null, 'council cannot close requests');

-- 6. Weekly summary (the email itself waits for H-5)
select tests.as_user('d1');
select throws_ok($$select public.weekly_council_summary()$$, '42501', null, 'council cannot read the summary');
select tests.as_user('a1');
select is((select (public.weekly_council_summary() ?& array['items_reviewed', 'median_hours', 'hides', 'mutes', 'escalations', 'codes_issued', 'items_overdue'])),
  true, 'the summary has every field');

-- 7. End of council service
select tests.as_user('d1');
select throws_ok($$select public.end_council_service(tests.u('d2'))$$, '42501', null, 'council cannot remove the flag');
select tests.as_user('a1');
select lives_ok($$select public.end_council_service(tests.u('d2'))$$, 'the operator removes the flag');
select is((select role::text from public.profiles where id = tests.u('d2')), 'student', 'the member is a student again');
select throws_ok($$select public.end_council_service(tests.u('e2'))$$, '22023', null, 'a non-member cannot have the flag removed');

select * from finish();
rollback;
