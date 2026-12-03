-- T-071 pgTAP: audience ratings. 1 to 5 for arguments, delivery, persuasiveness; an average shows only
-- once 3 or more people rated; no free text; one rating per person per speaker; roster students only.
-- Fake data only.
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
delete from public.motions;
delete from public.families;
delete from public.profiles;
delete from auth.users;

-- 31, 32 speakers; 61-64 audience; 65 outsider student; 41 judge
insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at)
select tests.u(x), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', x || '@example.invalid', now()
from unnest(array['31','32','61','62','63','64','65','41']) as x;
insert into public.profiles (id, role, status, display_name, grade)
select tests.u(x), case when x = '41' then 'mentor' else 'student' end::public.user_role,
  'active', 'Person ' || x, case when x = '41' then null else 10 end
from unnest(array['31','32','61','62','63','64','65','41']) as x;
insert into public.motions (id, text, status) values (tests.u('a1'), 'This house approves fake motions', 'approved');
insert into public.debates (id, motion_id, starts_at, status) values (tests.u('b1'), tests.u('a1'), now(), 'open');
insert into public.debate_roles (debate_id, user_id, role, side, position) values
  (tests.u('b1'), tests.u('31'), 'speaker', 'prop', 1),
  (tests.u('b1'), tests.u('32'), 'speaker', 'opp', 1),
  (tests.u('b1'), tests.u('61'), 'audience', null, null),
  (tests.u('b1'), tests.u('62'), 'audience', null, null),
  (tests.u('b1'), tests.u('63'), 'audience', null, null),
  (tests.u('b1'), tests.u('64'), 'audience', null, null),
  (tests.u('b1'), tests.u('41'), 'judge', null, null);

-- not open before the debate starts
select tests.as_user('61');
select throws_ok(format($$select public.rate_speaker(%L, %L, 4, 4, 4)$$, tests.u('b1'), tests.u('31')), 'P0001', null, 'ratings open when the debate starts');
reset role;
update public.debates set status = 'live' where id = tests.u('b1');

-- who may rate
select tests.as_user('65');
select throws_ok(format($$select public.rate_speaker(%L, %L, 4, 4, 4)$$, tests.u('b1'), tests.u('31')), '42501', null, 'a student not on the roster cannot rate');
select tests.as_user('41');
select throws_ok(format($$select public.rate_speaker(%L, %L, 4, 4, 4)$$, tests.u('b1'), tests.u('31')), '42501', null, 'a judge uses the ballot, not audience ratings');
reset role;
set local role anon;
select throws_ok(format($$select public.rate_speaker(%L, %L, 4, 4, 4)$$, tests.u('b1'), tests.u('31')), '42501', null, 'anon cannot rate');

-- rules
select tests.as_user('61');
select throws_ok(format($$select public.rate_speaker(%L, %L, 0, 4, 4)$$, tests.u('b1'), tests.u('31')), 'P0001', null, '0 is refused');
select throws_ok(format($$select public.rate_speaker(%L, %L, 4, 6, 4)$$, tests.u('b1'), tests.u('31')), 'P0001', null, '6 is refused');
select throws_ok(format($$select public.rate_speaker(%L, %L, 4, 4, null)$$, tests.u('b1'), tests.u('31')), 'P0001', null, 'all three are needed');
select throws_ok(format($$select public.rate_speaker(%L, %L, 4, 4, 4)$$, tests.u('b1'), tests.u('65')), 'P0001', null, 'only speakers are rated');
select throws_ok(format($$insert into public.ratings (debate_id, speaker_id, rater_id, score) values (%L, %L, %L, 5)$$, tests.u('b1'), tests.u('31'), tests.u('61')), '42501', null, 'a direct insert is refused');
select has_column('public', 'ratings', 'arguments', 'ratings has the arguments column');
select hasnt_column('public', 'ratings', 'comment', 'and no free-text column');

-- a speaker cannot rate themselves
select tests.as_user('31');
select throws_ok(format($$select public.rate_speaker(%L, %L, 5, 5, 5)$$, tests.u('b1'), tests.u('31')), 'P0001', null, 'a speaker cannot rate themselves');
select lives_ok(format($$select public.rate_speaker(%L, %L, 3, 3, 3)$$, tests.u('b1'), tests.u('32')), 'a speaker may rate the other team');

-- the 3-rater rule, for speaker 31
select tests.as_user('61');
select lives_ok(format($$select public.rate_speaker(%L, %L, 5, 4, 3)$$, tests.u('b1'), tests.u('31')), '61 rates 31');
select throws_ok(format($$select public.rate_speaker(%L, %L, 1, 1, 1)$$, tests.u('b1'), tests.u('31')), 'P0001', null, 'one rating each');
select is((public.speaker_rating_summary(tests.u('b1'))->0->>'raters')::int, 1, 'one rater so far');
select is((public.speaker_rating_summary(tests.u('b1'))->0->'average'), 'null'::jsonb, 'no average for one rater');
select tests.as_user('62');
select lives_ok(format($$select public.rate_speaker(%L, %L, 4, 3, 2)$$, tests.u('b1'), tests.u('31')), '62 rates 31');
select is((public.speaker_rating_summary(tests.u('b1'))->0->'average'), 'null'::jsonb, 'still no average for two raters');
select tests.as_user('63');
select lives_ok(format($$select public.rate_speaker(%L, %L, 3, 5, 4)$$, tests.u('b1'), tests.u('31')), '63 rates 31');
select is((public.speaker_rating_summary(tests.u('b1'))->0->'average'->>'arguments')::numeric, 4.0, 'three raters: arguments average 4.0');
select is((public.speaker_rating_summary(tests.u('b1'))->0->'average'->>'delivery')::numeric, 4.0, 'delivery average 4.0');
select is((public.speaker_rating_summary(tests.u('b1'))->0->'average'->>'persuasiveness')::numeric, 3.0, 'persuasiveness average 3.0');
select is((public.speaker_rating_summary(tests.u('b1'))->1->>'raters')::int, 1, 'speaker 32 has one rater and no average');
select is((public.speaker_rating_summary(tests.u('b1'))->1->'average'), 'null'::jsonb, 'speaker 32 average hidden');

-- the summary carries no rater identities, and nobody reads other people's rows
select ok(public.speaker_rating_summary(tests.u('b1'))::text !~ '0000000000(61|62|63)', 'the summary names no rater');
select is((select count(*)::int from public.ratings), 1, 'a rater sees only their own rows');
select tests.as_user('65');
select throws_ok(format($$select public.speaker_rating_summary(%L)$$, tests.u('b1')), '42501', null, 'an outsider cannot read the summary');
select tests.as_user('31');
select is((select count(*)::int from public.ratings), 1, 'a speaker sees only the rating they gave');

select * from finish();
rollback;
