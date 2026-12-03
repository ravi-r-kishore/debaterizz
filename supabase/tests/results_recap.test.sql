-- T-072 pgTAP: results and recap. The chair or the council writes a human recap; it goes through the
-- review queue; publishing reveals scores to speakers and awards XP once. Fake data only.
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

-- 31, 32 scored speakers; 34 unscored speaker; 11 moderator (chair); 33 watcher; 41, 42 judges; 51, 52 council
insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at)
select tests.u(x), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', x || '@example.invalid', now()
from unnest(array['31','32','34','11','33','41','42','51','52']) as x;
insert into public.profiles (id, role, status, display_name, grade)
select tests.u(x), case when x in ('41','42') then 'mentor' when x in ('51','52') then 'council' else 'student' end::public.user_role,
  'active', 'Person ' || x, case when x in ('41','42','51','52') then null else 10 end
from unnest(array['31','32','34','11','33','41','42','51','52']) as x;
insert into public.motions (id, text, status) values (tests.u('a1'), 'This house approves fake motions', 'approved');
insert into public.debates (id, motion_id, starts_at, status) values (tests.u('b1'), tests.u('a1'), now(), 'finished');
insert into public.debate_roles (debate_id, user_id, role, side, position) values
  (tests.u('b1'), tests.u('31'), 'speaker', 'prop', 1),
  (tests.u('b1'), tests.u('32'), 'speaker', 'opp', 1),
  (tests.u('b1'), tests.u('34'), 'speaker', 'opp', 2),
  (tests.u('b1'), tests.u('11'), 'moderator', null, null),
  (tests.u('b1'), tests.u('33'), 'audience', null, null),
  (tests.u('b1'), tests.u('41'), 'judge', null, null),
  (tests.u('b1'), tests.u('42'), 'judge', null, null);

-- judges score and pick (through the T-070 functions)
select tests.as_user('41');
select public.judge_submit_score(tests.u('b1'), tests.u('31'), 5, 5, 5, 'Excellent');
select public.judge_submit_score(tests.u('b1'), tests.u('32'), 3, 3, 3, 'Solid');
select public.judge_pick_winner(tests.u('b1'), 'prop');
select tests.as_user('42');
select public.judge_pick_winner(tests.u('b1'), 'prop');

-- who may write a recap
select tests.as_user('33');
select throws_ok(format($$select public.save_recap(%L, 'prop', 'A fine debate.')$$, tests.u('b1')), '42501', null, 'a watcher cannot write the recap');
select tests.as_user('31');
select throws_ok(format($$select public.save_recap(%L, 'prop', 'A fine debate.')$$, tests.u('b1')), '42501', null, 'a speaker cannot write the recap');
select tests.as_user('41');
select throws_ok(format($$select public.save_recap(%L, 'prop', 'A fine debate.')$$, tests.u('b1')), '42501', null, 'a judge cannot write the recap');
reset role;
set local role anon;
select throws_ok(format($$select public.save_recap(%L, 'prop', 'A fine debate.')$$, tests.u('b1')), '42501', null, 'anon cannot write the recap');

-- the chair writes it
select tests.as_user('11');
select throws_ok(format($$select public.save_recap(%L, 'prop', '   ')$$, tests.u('b1')), 'P0001', null, 'a blank recap is refused');
select throws_ok(format($$select public.save_recap(%L, 'prop', %L)$$, tests.u('b1'), repeat('x', 2001)), 'P0001', null, 'a recap over 2000 characters is refused');
select lives_ok(format($$select public.save_recap(%L, null, 'A fine debate.')$$, tests.u('b1')), 'the chair saves a recap; the winner comes from the judges');
reset role;
select is((select winner_side::text from public.results where debate_id = tests.u('b1')), 'prop', 'the judges majority is stored as the winner');
select is((select published_at is null from public.results where debate_id = tests.u('b1')), true, 'and it is not published yet');
select is((select count(*)::int from public.xp_events), 0, 'no XP before publishing');

-- nothing is visible yet
select tests.as_user('31');
select is((select count(*)::int from public.results), 0, 'a speaker cannot see the unpublished result');
select is((select count(*)::int from public.scores), 0, 'a speaker cannot see scores yet');

-- direct writes are closed
select tests.as_user('51');
select throws_ok(format($$update public.results set published_at = now() where debate_id = %L$$, tests.u('b1')), '42501', null, 'council cannot publish by a direct update');

-- the recap goes through the review queue
select tests.as_user('11');
select lives_ok(format($$select public.submit_for_review('recap', %L)$$, tests.u('b1')), 'the chair sends the recap for review');
select throws_ok(format($$select public.save_recap(%L, 'prop', 'Changed while waiting.')$$, tests.u('b1')), 'P0001', null, 'the recap is locked while it waits for review');
select throws_ok(format($$select public.review_decide(%L, 'approve', null)$$, (select id from public.review_items where item_id = tests.u('b1') and item_type = 'recap')), '42501', null, 'the chair cannot approve their own recap');
select tests.as_user('51');
select lives_ok(format($$select public.review_decide(%L, 'approve', null)$$, (select id from public.review_items where item_id = tests.u('b1') and item_type = 'recap')), 'a council member approves the recap');

-- reveal
reset role;
select is((select published_at is not null from public.results where debate_id = tests.u('b1')), true, 'the result is published');
select tests.as_user('31');
select is((select count(*)::int from public.scores), 1, 'a speaker now sees their own score');
select is((select count(*)::int from public.scores where speaker_id <> tests.u('31')), 0, 'and not another speaker''s');
select is((select count(*)::int from public.results), 1, 'and the result');

-- XP: once
reset role;
select is((select count(*)::int from public.xp_events where kind = 'speak' and debate_id = tests.u('b1')), 3, 'each of 3 speakers earned speak XP');
select is((select points from public.xp_events where kind = 'speak' and user_id = tests.u('31')), 20, 'at the council default of 20');
select is((select count(*)::int from public.xp_events where kind = 'feedback' and debate_id = tests.u('b1')), 2, 'the two scored speakers earned feedback XP');
select is((select count(*)::int from public.xp_events where kind = 'feedback' and user_id = tests.u('34')), 0, 'the unscored speaker did not');
select is((select points from public.xp_events where kind = 'watch' and user_id = tests.u('33')), 5, 'the watcher earned watch XP');
select is((select count(*)::int from public.xp_events where user_id in (tests.u('11'), tests.u('41'))), 0, 'staff earn no debate XP');
update public.results set published_at = now() where debate_id = tests.u('b1');
update public.results set recap_md = 'Edited later.' where debate_id = tests.u('b1');
select is((select count(*)::int from public.xp_events where debate_id = tests.u('b1')), 6, 'publishing again does not repeat XP');

-- locked after publishing
select tests.as_user('11');
select throws_ok(format($$select public.save_recap(%L, 'opp', 'Rewriting history.')$$, tests.u('b1')), 'P0001', null, 'no recap changes after publishing');

select * from finish();
rollback;
