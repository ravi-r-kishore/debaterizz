-- T-041 pgTAP: topic points visibility, council-only writes, https-only sources, server paging.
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
from unnest(array['d1','e1']) as x;
insert into public.profiles (id, role, status, display_name, grade) values
  (tests.u('d1'), 'council', 'active', 'Council One', 11),
  (tests.u('e1'), 'student', 'active', 'Student One', 9);

insert into public.motions (id, text, category, status, submitted_by) values
  ('00000000-0000-0000-0000-00000000a001', 'This house would fake one', 'Education', 'approved', tests.u('d1')),
  ('00000000-0000-0000-0000-00000000a002', 'This house would hide this draft', 'Education', 'draft', tests.u('e1'));
insert into public.motions (text, category, status, submitted_by)
select 'This house would fake paging ' || g, 'Sport', 'approved', tests.u('d1') from generate_series(1, 14) g;

select tests.as_user('d1');
select lives_ok($$insert into public.topic_points (motion_id, side, point, source_label, source_url)
  values ('00000000-0000-0000-0000-00000000a001', 'prop', 'A fake point', 'Fake source', 'https://example.invalid/a')$$,
  'council can add a point');
select throws_ok($$insert into public.topic_points (motion_id, side, point, source_url)
  values ('00000000-0000-0000-0000-00000000a001', 'opp', 'Bad link point', 'javascript:alert(1)')$$,
  '23514', null, 'non-https source is refused');
select throws_ok($$insert into public.topic_points (motion_id, side, point, source_url)
  values ('00000000-0000-0000-0000-00000000a001', 'opp', 'Bad link point', 'http://example.invalid')$$,
  '23514', null, 'plain http source is refused');
insert into public.topic_points (motion_id, side, point)
  values ('00000000-0000-0000-0000-00000000a002', 'prop', 'Point on a draft motion');

select tests.as_user('e1');
select is((select count(*)::int from public.topic_points), 1, 'student sees points of approved motions only');
select throws_ok($$insert into public.topic_points (motion_id, side, point)
  values ('00000000-0000-0000-0000-00000000a001', 'opp', 'Student point')$$,
  '42501', null, 'student cannot add a point');
select is((select count(*)::int from public.list_topics(null, null, 1)), 12, 'page 1 has 12');
select is((select max(total)::int from public.list_topics(null, null, 1)), 15, 'total is reported');
select is((select count(*)::int from public.list_topics(null, null, 2)), 3, 'page 2 has the rest');
select is((select count(*)::int from public.list_topics('Sport', null, 1)), 12, 'category filter');
select is((select count(*)::int from public.list_topics(null, 'hide this', 1)), 0, 'drafts are not listed');
select is((select count(*)::int from public.list_topics(null, '100%', 1)), 0, 'percent is literal in search');
select is((select count(*)::int from public.list_topics(null, 'PAGING 1', 1)), 6, 'search is case-insensitive');
select is((select array_agg(c) from public.list_topic_categories() c), array['Education','Sport'], 'categories');
select lives_ok($$insert into public.motions (text, category, why_good, submitted_by)
  values ('This house would try a fake idea', 'Education', 'It is fun', tests.u('e1'))$$,
  'student can propose a motion idea');

select * from finish();
rollback;
