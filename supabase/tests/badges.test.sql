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

select is((select count(*)::int from public.badges), 12, 'the 12 badges exist (2026-12-17)');
select ok(not exists (select 1 from public.badges where id = 'weekly-champion'), 'Weekly Champion is retired');
select is((select name from public.badges where id = 'audience-favourite'), 'Crowd Pick', 'Audience Favourite is now Crowd Pick');

select is((select count(*)::int from public.user_badges), 0, 'no badge before publishing');
-- the judge marks 31's reply speech and 33 as a standout before the result is published
select tests.as_user('41');
select lives_ok(format($$select public.judge_mark_speech(%L, %L, true, false)$$, tests.u('b1'), tests.u('31')), 'a judge can mark a reply speech');
select lives_ok(format($$select public.judge_mark_speech(%L, %L, false, true)$$, tests.u('b1'), tests.u('33')), 'and a standout');
select is(jsonb_array_length(public.judge_my_ballot(tests.u('b1'))->'marks'), 2, 'the ballot returns the marks');
select tests.as_user('61');
select throws_ok(format($$select public.judge_mark_speech(%L, %L, true, true)$$, tests.u('b1'), tests.u('34')), '42501', null, 'a watcher cannot mark');
select throws_ok($$insert into public.speech_marks (debate_id, judge_id, speaker_id) values ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000061', '00000000-0000-0000-0000-000000000034')$$, '42501', null, 'no direct writes to speech_marks');
reset role;

insert into public.results (debate_id, winner_side, recap_md, published_at) values (tests.u('b1'), 'prop', 'Fine.', now());
select is((select count(*)::int from public.user_badges where badge_id = 'first-mic'), 4, 'every speaker gets First Mic');
select is((select count(*)::int from public.user_badges where badge_id = 'first-mic' and user_id in (tests.u('61'), tests.u('41'))), 0, 'audience and judges do not');
select is((select user_id from public.user_badges where badge_id = 'audience-favourite'), tests.u('34'), 'the best-rated speaker gets Crowd Pick');
select is((select user_id from public.user_badges where badge_id = 'reply-ready'), tests.u('31'), 'the marked reply gets Reply Ready');
select is((select user_id from public.user_badges where badge_id = 'mentors-nod'), tests.u('33'), 'the standout gets Mentor''s Nod');
select is((select count(*)::int from public.user_badges where badge_id in ('full-bench', 'both-sides')), 0, 'one debate is not enough for Full Bench or Both Sides');
select ok(exists (select 1 from public.user_badges where badge_id = 'streak-starter' and user_id = tests.u('61')), 'XP this week gives Streak Starter');
select is((select count(*)::int from public.user_badges where user_id = tests.u('41')), 0, 'the mentor gets no badges');
create temp table n_before as select count(*) n from public.user_badges;
update public.results set published_at = now() where debate_id = tests.u('b1');
select is((select count(*)::int from public.user_badges), (select n::int from n_before), 'publishing again awards nothing twice');
select tests.as_user('31');
select throws_ok(format($$select public.judge_mark_speech(%L, %L, true, true)$$, tests.u('b1'), tests.u('31')), '42501', null, 'a speaker cannot mark themselves');
reset role;

-- gallery: earned and locked
select tests.as_user('34');
select is((select count(*)::int from public.badge_gallery()), 12, 'the gallery lists all 12');
select ok((select count(*)::int from public.badge_gallery() where earned) >= 2, '34 has First Mic and Crowd Pick');
select ok((select count(*)::int from public.badge_gallery() where not earned) >= 1, 'and the others as locked');
reset role;
set local role anon;
select throws_ok($$select * from public.badge_gallery()$$, '42501', null, 'anon cannot read the gallery');
reset role;

-- a second debate on the other side, in positions 3: Full Bench and Both Sides
insert into public.debates (id, motion_id, starts_at, status) values (tests.u('b2'), tests.u('a1'), now(), 'finished');
insert into public.debate_roles (debate_id, user_id, role, side, position) values
  (tests.u('b2'), tests.u('31'), 'speaker', 'opp', 3),
  (tests.u('b2'), tests.u('32'), 'speaker', 'prop', 3);
-- 32 has now spoken as 2nd (b1) and 3rd (b2); a third debate as 1st completes Full Bench
insert into public.debates (id, motion_id, starts_at, status) values (tests.u('b3'), tests.u('a1'), now(), 'finished');
insert into public.debate_roles (debate_id, user_id, role, side, position) values (tests.u('b3'), tests.u('32'), 'speaker', 'prop', 1);
insert into public.results (debate_id, winner_side, recap_md, published_at) values (tests.u('b2'), 'opp', 'Fine.', now());
select ok(exists (select 1 from public.user_badges where badge_id = 'both-sides' and user_id = tests.u('31')), 'prop then opp gives Both Sides');
select ok(not exists (select 1 from public.user_badges where badge_id = 'both-sides' and user_id = tests.u('32')), 'prop twice does not');
select ok(not exists (select 1 from public.user_badges where badge_id = 'full-bench' and user_id = tests.u('32')), 'positions 2 and 3 are not yet Full Bench');
insert into public.results (debate_id, winner_side, recap_md, published_at) values (tests.u('b3'), 'prop', 'Fine.', now());
select ok(exists (select 1 from public.user_badges where badge_id = 'full-bench' and user_id = tests.u('32')), 'positions 1, 2 and 3 give Full Bench');

-- dossiers, motions, ratings
insert into public.dossiers (id, motion_id, body_md, status, author_id)
values (tests.u('d1'), tests.u('a1'), 'Notes', 'approved', tests.u('62'));
select ok(exists (select 1 from public.user_badges where badge_id = 'researcher' and user_id = tests.u('62')), 'one approved dossier gives Researcher');
select ok(not exists (select 1 from public.user_badges where badge_id = 'archivist'), 'but not Archivist');
insert into public.dossiers (id, motion_id, body_md, status, author_id)
select tests.u('d' || g), tests.u('a1'), 'Notes', 'approved', tests.u('62') from generate_series(2, 5) g;
select ok(exists (select 1 from public.user_badges where badge_id = 'archivist' and user_id = tests.u('62')), 'five give Archivist');
insert into public.motions (id, text, status, submitted_by) values (tests.u('a2'), 'This house likes tests', 'submitted', tests.u('63'));
select ok(not exists (select 1 from public.user_badges where badge_id = 'motion-maker'), 'a submitted motion gives nothing');
update public.motions set status = 'approved' where id = tests.u('a2');
select ok(exists (select 1 from public.user_badges where badge_id = 'motion-maker' and user_id = tests.u('63')), 'an approved motion gives Motion Maker');
insert into public.ratings (debate_id, speaker_id, rater_id, score, arguments, delivery, persuasiveness)
select tests.u('b1'), tests.u(sp), tests.u('61'), 3, 4, 4, 4 from unnest(array['32', '33']) as sp;
select ok(not exists (select 1 from public.user_badges where badge_id = 'fair-critic'), 'four ratings are not enough');
insert into public.ratings (debate_id, speaker_id, rater_id, score, arguments, delivery, persuasiveness)
values (tests.u('b2'), tests.u('31'), tests.u('61'), 3, 4, 4, 4);
select ok(exists (select 1 from public.user_badges where badge_id = 'fair-critic' and user_id = tests.u('61')), 'five ratings give Fair Critic');

-- a tie in audience ratings gives no Crowd Pick
delete from public.user_badges;
delete from public.results;
delete from public.ratings;
delete from public.speech_marks;
insert into public.results (debate_id, winner_side, recap_md, published_at) values (tests.u('b1'), 'prop', 'Fine.', now());
select is((select count(*)::int from public.user_badges where badge_id = 'audience-favourite'), 0, 'missing ratings award no Crowd Pick');

select * from finish();
rollback;
