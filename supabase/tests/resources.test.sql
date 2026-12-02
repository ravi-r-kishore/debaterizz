-- T-043 pgTAP: resource library. Students and mentors can submit (as their own, private until
-- approved); the link must be https, with no password, and not on a blocked domain; listing is
-- server-paged, filtered and sorted from a fixed list of columns.
begin;
select no_plan();

create schema tests;
grant usage on schema tests to public;
create function tests.u(t text) returns uuid language sql immutable as
  $$ select ('00000000-0000-0000-0000-0000000000' || t)::uuid $$;
create function tests.as_user(t text) returns void language plpgsql as $$
begin
  execute 'reset role';
  -- council members act only with the authenticator app and the first-login steps done (T-046a)
  insert into public.council_onboarding select id, now(), now(), now(), now() from public.profiles
    where id = tests.u(t) and role = 'council' on conflict do nothing;
  perform set_config('request.jwt.claims', json_build_object('sub', tests.u(t), 'role', 'authenticated', 'aal', 'aal2')::text, true);
  perform set_config('request.jwt.claim.sub', tests.u(t)::text, true);
  execute 'set local role authenticated';
end $$;
create function tests.d(b text) returns uuid language sql security definer as
  $$ select id from public.resources where title = b $$;
grant execute on all functions in schema tests to public;

delete from public.review_items;
delete from public.resources;
delete from public.blocked_domains;
delete from public.results;
delete from public.debates;
delete from public.dossiers;
delete from public.motions;
delete from public.consents;
delete from public.families;
delete from public.profiles;
delete from auth.users;

insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at)
select tests.u(x), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', x || '@example.invalid', now()
from unnest(array['d1','e1','e2']) as x;
insert into public.profiles (id, role, status, display_name, grade) values
  (tests.u('d1'), 'council', 'active', 'Council One', 11),
  (tests.u('e1'), 'student', 'active', 'Student One', 9),
  (tests.u('e2'), 'student', 'active', 'Student Two', 9);
insert into public.blocked_domains (domain, added_by) values ('bad.example', tests.u('d1'));

select tests.as_user('e1');
select lives_ok($$insert into public.resources (title, url, format, level, topic, description, submitted_by)
  values ('Speech guide', 'https://good.example/guide', 'guide', 'junior', 'Education', 'How to structure a speech', tests.u('e1'))$$,
  'a student can propose a resource');
select throws_ok($$insert into public.resources (title, url, format, submitted_by)
  values ('Plain http', 'http://good.example/x', 'guide', tests.u('e1'))$$, '23514', null, 'http links are refused');
select throws_ok($$insert into public.resources (title, url, format, submitted_by)
  values ('Password link', 'https://user:pw@good.example/x', 'guide', tests.u('e1'))$$, '23514', null, 'links with a password are refused');
select throws_ok($$insert into public.resources (title, url, format, submitted_by)
  values ('Script link', 'javascript:alert(1)', 'guide', tests.u('e1'))$$, '23514', null, 'javascript links are refused');
select throws_ok($$insert into public.resources (title, url, format, submitted_by)
  values ('Blocked', 'https://www.bad.example/x', 'guide', tests.u('e1'))$$, '23514', null, 'blocked domains are refused, subdomains too');
select throws_ok($$insert into public.resources (title, url, format, submitted_by)
  values ('Odd format', 'https://good.example/x', 'video', tests.u('e1'))$$, '23514', null, 'format must be guide, dossier or template');
select throws_ok($$insert into public.resources (title, url, format, submitted_by, status)
  values ('Self approved', 'https://good.example/x', 'guide', tests.u('e1'), 'approved')$$, '42501', null, 'a student cannot approve their own resource');
select throws_ok($$insert into public.resources (title, url, format, submitted_by)
  values ('Not me', 'https://good.example/x', 'guide', tests.u('e2'))$$, '42501', null, 'a resource cannot be submitted in someone else''s name');

-- Private until approved.
select is((select count(*)::int from public.resources), 1, 'the author sees their own draft');
select tests.as_user('e2');
select is((select count(*)::int from public.resources), 0, 'another student does not');

-- Through the queue.
select tests.as_user('e1');
select lives_ok($$select public.submit_for_review('resource', tests.d('Speech guide'))$$, 'the author sends it for review');
select tests.as_user('d1');
select public.review_decide((select id from public.review_items where item_id = tests.d('Speech guide')), 'approve', null);

-- Seed more so paging and filters can be tested (as council, who may insert).
select tests.as_user('d1');
insert into public.resources (title, url, format, level, topic, description, status, submitted_by)
select 'Template ' || lpad(i::text, 2, '0'), 'https://good.example/t' || i, 'template', 'senior', 'Health', 'x', 'approved', tests.u('d1')
from generate_series(1, 14) i;

select tests.as_user('e2');
select is((select count(*)::int from public.list_resources(null, null, null, 'title', 'asc', 1)), 12, 'a page holds 12');
select is((select total::int from public.list_resources(null, null, null, 'title', 'asc', 1) limit 1), 15, 'the total is for the whole result');
select is((select count(*)::int from public.list_resources(null, null, null, 'title', 'asc', 2)), 3, 'page 2 holds the rest');
select is((select count(*)::int from public.list_resources('guide', null, null, 'title', 'asc', 1)), 1, 'format filter');
select is((select count(*)::int from public.list_resources(null, 'senior', 'Health', 'title', 'asc', 1)), 12, 'level and topic filters combine');
select is((select title from public.list_resources(null, null, null, 'title', 'desc', 1) limit 1), 'Template 14', 'sorting descending by title');
select lives_ok($$select * from public.list_resources(null, null, null, 'title; drop table public.resources', 'asc; --', 1)$$,
  'an unknown sort column falls back safely');
select is((select count(*)::int from public.resources), 15, 'and nothing was dropped');
select tests.as_user('e1');
select is((select count(*)::int from public.list_resources(null, null, null, 'title', 'asc', 1) where title = 'Speech guide'), 1, 'the approved resource is listed');

select * from finish();
rollback;
