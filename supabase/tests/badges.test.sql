-- T-080 pgTAP: badge gallery, Weekly Champion, Audience Favourite; XP and badges awarded once. Fake data only.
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
delete from public.motions;
delete from public.families;
delete from public.profiles;
delete from auth.users;

-- 31, 32 prop; 33, 34 opp (all speakers); 61, 62, 63 audience; 41 judge
insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at)
select tests.u(x), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', x || '@example.invalid', now()
from unnest(array['31','32','33','34','61','62','63','41']) as x;
insert into public.profiles (id, role, status, display_name, grade)
select tests.u(x), case when x = '41' then 'mentor' else 'student' end::public.user_role, 'active', 'Person ' || x,
  case when x = '41' then null else 10 end
from unnest(array['31','32','33','34','61','62','63','41']) as x;
insert into public.motions (id, text, status) values (tests.u('a1'), 'This house approves fake motions', 'approved');
insert into public.debates (id, motion_id, starts_at, status) values (tests.u('b1'), tests.u('a1'), now(), 'finished');
insert into public.debate_roles (debate_id, user_id, role, side, position) values
  (tests.u('b1'), tests.u('31'), 'speaker', 'prop', 1),
  (tests.u('b1'), tests.u('32'), 'speaker', 'prop', 2),
  (tests.u('b1'), tests.u('33'), 'speaker', 'opp', 1),
  (tests.u('b1'), tests.u('34'), 'speaker', 'opp', 2),
  (tests.u('b1'), tests.u('61'), 'audience', null, null),
  (tests.u('b1'), tests.u('62'), 'audience', null, null),
  (tests.u('b1'), tests.u('63'), 'audience', null, null),
  (tests.u('b1'), tests.u('41'), 'judge', null, null);
insert into public.scores (debate_id, judge_id, speaker_id, style, content, strategy, feedback) values
  (tests.u('b1'), tests.u('41'), tests.u('31'), 30, 30, 15, 'a'),
  (tests.u('b1'), tests.u('41'), tests.u('32'), 30, 30, 15, 'a'),
  (tests.u('b1'), tests.u('41'), tests.u('33'), 24, 24, 12, 'a'),
  (tests.u('b1'), tests.u('41'), tests.u('34'), 24, 24, 12, 'a');
-- audience: 34 is the favourite (everyone gives 5), 31 gets 3s
insert into public.ratings (debate_id, speaker_id, rater_id, score, arguments, delivery, persuasiveness)
select tests.u('b1'), tests.u(sp), tests.u(r), 3, v, v, v
from (values ('34', 5), ('31', 3)) as t(sp, v), unnest(array['61','62','63']) as r;

select ok(exists (select 1 from public.badges where id = 'weekly-champion'), 'Weekly Champion exists in the gallery');
select ok(exists (select 1 from public.badges where id = 'audience-favourite'), 'Audience Favourite exists in the gallery');

select is((select count(*)::int from public.user_badges), 0, 'no badge before publishing');
insert into public.results (debate_id, winner_side, recap_md, published_at) values (tests.u('b1'), 'prop', 'Fine.', now());
select is((select count(*)::int from public.user_badges where badge_id = 'weekly-champion'), 2, 'both speakers on the higher-scoring team get Weekly Champion');
select is((select count(*)::int from public.user_badges where badge_id = 'weekly-champion' and user_id in (tests.u('31'), tests.u('32'))), 2, 'and they are the prop speakers');
select is((select user_id from public.user_badges where badge_id = 'audience-favourite'), tests.u('34'), 'the best-rated speaker gets Audience Favourite');
update public.results set published_at = now() where debate_id = tests.u('b1');
select is((select count(*)::int from public.user_badges), 3, 'publishing again awards nothing twice');

-- gallery: earned and locked
select tests.as_user('31');
select is((select count(*)::int from public.badge_gallery() where earned), 1, 'speaker 31 sees one earned badge');
select ok((select count(*)::int from public.badge_gallery() where not earned) >= 1, 'and the others as locked');
select is((select count(*)::int from public.user_badges), 1, 'the table shows only their own badges');
select tests.as_user('34');
select is((select count(*)::int from public.badge_gallery() where earned), 1, '34 earned only Audience Favourite');
reset role;
set local role anon;
select throws_ok($$select * from public.badge_gallery()$$, '42501', null, 'anon cannot read the gallery');
reset role;

-- a tie in audience ratings gives no favourite; a score tie gives no champion
delete from public.user_badges;
delete from public.results;
delete from public.ratings;
update public.scores set style = 30, content = 30, strategy = 15;
insert into public.results (debate_id, winner_side, recap_md, published_at) values (tests.u('b1'), 'prop', 'Fine.', now());
select is((select count(*)::int from public.user_badges), 0, 'ties and missing ratings award nothing');

select * from finish();
rollback;
