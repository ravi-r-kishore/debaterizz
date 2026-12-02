-- T-045 pgTAP: public blog. Visitors read approved posts only, never who wrote them;
-- listing is server-paged; limits on title and body.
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
create function tests.as_anon() returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
  execute 'set local role anon';
end $$;
grant execute on all functions in schema tests to public;

delete from public.review_items;
delete from public.blog_posts;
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
from unnest(array['d1','d2','e1']) as x;
insert into public.profiles (id, role, status, display_name, grade) values
  (tests.u('d1'), 'council', 'active', 'Council One', 11),
  (tests.u('d2'), 'council', 'active', 'Council Two', 11),
  (tests.u('e1'), 'student', 'active', 'Student One', 9);
insert into public.blog_posts (title, body_md, author_id, status, approved_by, published_at)
select 'Post ' || n, 'Body of post ' || n || repeat(' words', 100), tests.u('d1'), 'approved', tests.u('d2'),
       now() - (n || ' days')::interval
from generate_series(1, 12) n;
insert into public.blog_posts (title, body_md, author_id, status) values
  ('Hidden draft', 'not public', tests.u('d1'), 'draft'),
  ('Waiting', 'not public', tests.u('e1'), 'submitted');

select tests.as_anon();
select is((select count(*)::int from public.list_blog_posts(1)), 10, 'the list is paged at 10');
select is((select count(*)::int from public.list_blog_posts(2)), 2, 'page two holds the rest');
select is((select max(total) from public.list_blog_posts(1)), 12::bigint, 'the total counts approved posts only');
select is((select title from public.list_blog_posts(1) limit 1), 'Post 1', 'newest first');
select ok((select max(char_length(excerpt)) from public.list_blog_posts(1)) <= 300, 'excerpts are short');
select is((select count(*)::int from public.get_blog_post((select id from public.blog_posts where title = 'Post 3'))), 1, 'one approved post can be read');
select is((select count(*)::int from public.get_blog_post((select id from public.blog_posts where title = 'Hidden draft'))), 0, 'a draft cannot be read');
select throws_ok($$select author_id from public.blog_posts$$, '42501', null, 'visitors cannot read the author column');
select throws_ok($$select approved_by from public.blog_posts$$, '42501', null, 'visitors cannot read the approver column');
select is((select count(*)::int from public.blog_posts), 12, 'visitors see approved rows only');
select ok(not exists (
  select 1 from pg_proc p, unnest(p.proargnames) as n(name)
   where p.pronamespace = 'public'::regnamespace and p.proname in ('list_blog_posts', 'get_blog_post')
     and n.name in ('author_id', 'approved_by', 'display_name')
),'the public functions return no author columns');

select tests.as_user('d1');
select throws_ok($$insert into public.blog_posts (title, body_md, author_id) values (repeat('x', 121), 'b', tests.u('d1'))$$,
  '23514', null, 'titles are limited to 120 characters');
select throws_ok($$insert into public.blog_posts (title, body_md, author_id) values ('t', repeat('x', 20001), tests.u('d1'))$$,
  '23514', null, 'bodies are limited to 20,000 characters');
select throws_ok($$insert into public.blog_posts (title, body_md, author_id) values ('', 'b', tests.u('d1'))$$,
  '23514', null, 'a title is needed');

select * from finish();
rollback;
