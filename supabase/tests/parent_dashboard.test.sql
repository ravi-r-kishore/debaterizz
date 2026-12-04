-- T-090 pgTAP: parent dashboard. A parent sees only their own children, XP history only, can export and
-- delete (with a confirm word). Deleting leaves no row about the child anywhere. Fake data only.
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
delete from public.invites;
delete from public.families;
delete from public.profiles;
delete from auth.users;

-- 11 parent of 21 (named Zed Fake) and 23; 12 parent of 22; 31 is another student; 41 a mentor
insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at)
select tests.u(x), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', x || '@example.invalid', now()
from unnest(array['11','12','21','22','23','31','41']) as x;
insert into public.profiles (id, role, status, display_name, grade)
select tests.u(x),
  case when x in ('11','12') then 'parent' when x = '41' then 'mentor' else 'student' end::public.user_role,
  'active', case when x = '21' then 'Zed Fake' else 'Person ' || x end,
  case when x in ('11','12','41') then null else 9 end
from unnest(array['11','12','21','22','23','31','41']) as x;
insert into public.families (parent_id, child_id, consent_version, consent_scope, consented_at) values
  (tests.u('11'), tests.u('21'), 'v1', '{"photo": false, "chat": true, "leaderboard": true}', now()),
  (tests.u('11'), tests.u('23'), 'v1', '{"photo": false, "chat": false, "leaderboard": false}', now()),
  (tests.u('12'), tests.u('22'), 'v1', '{"photo": false, "chat": false, "leaderboard": false}', now());
insert into public.consents (parent_id, child_id, version, scope) values (tests.u('11'), tests.u('21'), 'v1', '{"account": true}');

insert into public.motions (id, text, status, submitted_by) values
  (tests.u('a1'), 'This house approves fake motions', 'approved', tests.u('31')),
  (tests.u('a2'), 'This house suggests a second fake idea', 'submitted', tests.u('21'));
insert into public.debates (id, motion_id, starts_at, status) values (tests.u('b1'), tests.u('a1'), now(), 'finished');
insert into public.debate_roles (debate_id, user_id, role, side, position) values
  (tests.u('b1'), tests.u('21'), 'speaker', 'prop', 1),
  (tests.u('b1'), tests.u('31'), 'speaker', 'opp', 1),
  (tests.u('b1'), tests.u('41'), 'judge', null, null);
insert into public.results (debate_id, winner_side, recap_md, published_at) values (tests.u('b1'), 'prop', 'Fine.', now());
insert into public.signups (debate_id, user_id, status) values (tests.u('b1'), tests.u('21'), 'confirmed');
insert into public.scores (debate_id, judge_id, speaker_id, style, content, strategy, feedback) values
  (tests.u('b1'), tests.u('41'), tests.u('21'), 30, 30, 15, 'Clear structure.'),
  (tests.u('b1'), tests.u('41'), tests.u('31'), 20, 20, 10, 'Other child feedback.');
insert into public.chat_messages (debate_id, user_id, text) values
  (tests.u('b1'), tests.u('21'), 'Hello from Zed'), (tests.u('b1'), tests.u('31'), 'Hi from 31');
insert into public.dossiers (id, motion_id, body_md, status, author_id) values
  (tests.u('d1'), tests.u('a1'), 'Zed draft notes', 'draft', tests.u('21'));
insert into public.xp_events (user_id, kind, points) values (tests.u('21'), 'speak', 20), (tests.u('21'), 'watch', 5), (tests.u('31'), 'speak', 20);
insert into public.user_badges (user_id, badge_id) values (tests.u('21'), 'weekly-champion');
insert into public.topic_votes (motion_id, user_id) values (tests.u('a1'), tests.u('21'));
insert into public.invites (code, issued_by, used_by, used_at) values ('FAKE-CODE-1', tests.u('41'), tests.u('21'), now());

-- children list
select tests.as_user('11');
select is((select count(*)::int from public.parent_children()), 2, 'parent 11 sees their two children');
select is((select count(*)::int from public.parent_children() where display_name = 'Person 22'), 0, 'and not another family''s child');
select ok((select (consent ->> 'chat')::boolean from public.parent_children() where child_id = tests.u('21')), 'consent switches are shown');

-- XP history only
select is((select count(*)::int from public.parent_child_xp(tests.u('21'))), 4, 'XP history lists all XP rows (two seeded, the publish award and the sign-up award)');
select throws_ok($$select * from public.parent_child_xp('00000000-0000-0000-0000-000000000022')$$, '42501', null, 'XP of another family''s child is refused');

-- another parent, a student, a mentor and anon are refused
select tests.as_user('12');
select throws_ok($$select public.parent_export_child('00000000-0000-0000-0000-000000000021')$$, '42501', null, 'another parent cannot export');
select throws_ok($$select public.parent_delete_child('00000000-0000-0000-0000-000000000021', 'DELETE')$$, '42501', null, 'another parent cannot delete');
select tests.as_user('21');
select throws_ok($$select public.parent_delete_child('00000000-0000-0000-0000-000000000021', 'DELETE')$$, '42501', null, 'a child cannot delete themselves');
select throws_ok($$select * from public.parent_children()$$, '42501', null, 'a student cannot open the parent area');
select tests.as_user('41');
select throws_ok($$select public.parent_export_child('00000000-0000-0000-0000-000000000021')$$, '42501', null, 'a mentor cannot export');
reset role;
set local role anon;
select throws_ok($$select public.parent_export_child('00000000-0000-0000-0000-000000000021')$$, '42501', null, 'anon cannot export');
reset role;

-- export
select tests.as_user('11');
create temp table exp as select public.parent_export_child(tests.u('21')) as j;
grant select on exp to public;
select is((select j -> 'profile' ->> 'display_name' from exp), 'Zed Fake', 'export has the profile');
select is((select jsonb_array_length(j -> 'xp_events') from exp), 4, 'export has the XP rows');
select is((select jsonb_array_length(j -> 'chat_messages') from exp), 1, 'export has only the child''s chat');
select is((select jsonb_array_length(j -> 'feedback_received') from exp), 1, 'export has their own feedback only');
select ok((select j::text from exp) not like '%Other child feedback%' and (select j::text from exp) not like '%Hi from 31%', 'no other child''s text in the export');
select ok((select j::text from exp) not like '%00000000-0000-0000-0000-000000000041%', 'judge identity is not in the export');
select ok((select j ->> 'markdown' from exp) like '%Zed Fake%', 'export includes a readable Markdown version');
reset role;
select is((select count(*)::int from public.audit_log where action = 'export_child'), 1, 'the export is audited');
select tests.as_user('11');

-- delete: wrong confirm word does nothing
select throws_ok($$select public.parent_delete_child('00000000-0000-0000-0000-000000000021', 'yes')$$, 'P0001', null, 'a wrong confirm word is refused');
select is((select count(*)::int from public.profiles where id = tests.u('21')), 1, 'child is still there');

-- delete for real
select is(public.parent_delete_child(tests.u('21'), 'DELETE'), 'ok', 'delete with the confirm word works');
reset role;
select is((select count(*)::int from public.profiles where id = tests.u('21')), 0, 'profile is gone');
select is((select count(*)::int from auth.users where id = tests.u('21')), 0, 'login is gone');
-- no table keeps a reference to the child
do $$
declare r record; n int; total int := 0;
begin
  for r in
    select c.conrelid::regclass as t, a.attname as col
    from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey)
    where c.contype = 'f' and c.confrelid = 'public.profiles'::regclass and c.connamespace = 'public'::regnamespace
  loop
    execute format('select count(*) from %s where %I = %L', r.t, r.col, '00000000-0000-0000-0000-000000000021') into n;
    total := total + n;
  end loop;
  create temp table leftover as select total as n;
end $$;
select is((select n from leftover), 0, 'no row anywhere still points at the child');
select is((select count(*)::int from public.chat_messages where text like '%Zed%'), 0, 'their chat is gone');
select is((select count(*)::int from public.dossiers where body_md like '%Zed%'), 0, 'their draft is gone');
select is((select count(*)::int from public.motions where id = tests.u('a2')), 0, 'their unapproved motion is gone');
select is((select count(*)::int from public.motions where id = tests.u('a1')), 1, 'other people''s content is untouched');
select is((select count(*)::int from public.xp_events where user_id = tests.u('31')), 3, 'the other child keeps their XP');
select is((select count(*)::int from public.profiles where id = tests.u('23')), 1, 'the sibling is untouched');
select is((select count(*)::int from public.audit_log where action = 'delete_child'), 1, 'the deletion is audited');
select is((select count(*)::int from public.audit_log where target ilike '%Zed%' or action ilike '%Zed%'), 0, 'the audit entry holds no name');

select * from finish();
rollback;
