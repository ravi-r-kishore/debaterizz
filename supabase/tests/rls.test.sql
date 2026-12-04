-- T-014 pgTAP: permission tests for every role, written before the policies (T-013).
-- Roles: anon, student s1 (a1), other student s2 (a2), parent p1 of s1 (b1), other parent p2 of s2 (b2),
-- mentor m1 (d1), council c1 (c1), operator o1 (e1). Fake data only.
begin;
select no_plan();

create schema tests;
grant usage on schema tests to public;
create function tests.u(t text) returns uuid language sql immutable as
  $$ select ('00000000-0000-0000-0000-0000000000' || t)::uuid $$;
create function tests.as_user(t text) returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', tests.u(t), 'role', 'authenticated')::text, true);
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
create function tests.as_owner() returns void language plpgsql as $$
begin execute 'reset role'; end $$;
create function tests.n(q text) returns int language plpgsql as $$
declare c int; begin execute q; get diagnostics c = row_count; return c; end $$;
grant execute on all functions in schema tests to public;

-- ---------- fake data (inserted as table owner) ----------
-- Clear the dev seed inside this transaction so counts are exact; rolled back at the end.
delete from public.debates;
delete from public.dossiers;
delete from public.motions;
delete from public.families;
delete from public.profiles;
delete from auth.users;
insert into auth.users (id, instance_id, aud, role)
select tests.u(x), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated'
from unnest(array['a1','a2','b1','b2','d1','c1','e1']) as x;
insert into public.profiles (id, role, status, display_name, grade, band) values
  (tests.u('a1'), 'student',  'active', 'Student One', 7,  'junior'),
  (tests.u('a2'), 'student',  'active', 'Student Two', 10, 'senior'),
  (tests.u('b1'), 'parent',   'active', 'Parent One', null, null),
  (tests.u('b2'), 'parent',   'active', 'Parent Two', null, null),
  (tests.u('d1'), 'mentor',   'active', 'Mentor One', null, null),
  (tests.u('c1'), 'council',  'active', 'Council One', 11, 'senior'),
  (tests.u('e1'), 'operator', 'active', 'Operator One', null, null);
insert into public.families (parent_id, child_id, consent_scope) values
  (tests.u('b1'), tests.u('a1'), '{"photo": false, "chat": true, "leaderboard": false}'),
  (tests.u('b2'), tests.u('a2'), '{"photo": false, "chat": false, "leaderboard": false}');
insert into public.consents (parent_id, child_id, version, scope)
  values (tests.u('b1'), tests.u('a1'), 'v0-draft', '{"chat": true}');
insert into public.invites (code, issued_by) values ('FAKECODE01', tests.u('c1'));
insert into public.motions (id, text, status, submitted_by) values
  ('10000000-0000-0000-0000-000000000001', 'This house approves fake motion A', 'approved',  tests.u('a1')),
  ('10000000-0000-0000-0000-000000000002', 'This house submits fake motion B',  'submitted', tests.u('a1')),
  ('10000000-0000-0000-0000-000000000003', 'This house submits fake motion C',  'submitted', tests.u('a2')),
  ('10000000-0000-0000-0000-000000000004', 'This house submits fake motion D',  'submitted', tests.u('c1'));
insert into public.dossiers (id, motion_id, status, author_id) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'approved', tests.u('a2')),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'draft',    tests.u('a1')),
  ('20000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', 'draft',    tests.u('a2')),
  ('20000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000001', 'submitted', tests.u('c1'));
insert into public.resources (title, format, status) values ('Fake guide', 'guide', 'approved'), ('Fake draft guide', 'guide', 'submitted');
insert into public.blog_posts (id, title, author_id, status) values
  ('40000000-0000-0000-0000-000000000001', 'Fake public post', tests.u('a1'), 'approved'),
  ('40000000-0000-0000-0000-000000000002', 'Fake draft post',  tests.u('a2'), 'draft');
insert into public.settings (key, value) values ('test.setting', '1');
insert into public.debates (id, motion_id, starts_at, meet_link, status, chat_locked) values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', now(), 'https://meet.example.invalid/one', 'live', false),
  ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', now() - interval '1 day', 'https://meet.example.invalid/two', 'finished', true);
insert into public.debate_roles (debate_id, user_id, role, side, position) values
  ('30000000-0000-0000-0000-000000000001', tests.u('a1'), 'speaker', 'prop', 1),
  ('30000000-0000-0000-0000-000000000001', tests.u('d1'), 'judge', null, null),
  ('30000000-0000-0000-0000-000000000002', tests.u('a1'), 'speaker', 'prop', 1),
  ('30000000-0000-0000-0000-000000000002', tests.u('d1'), 'judge', null, null);
insert into public.signups (debate_id, user_id) values
  ('30000000-0000-0000-0000-000000000001', tests.u('a1')),
  ('30000000-0000-0000-0000-000000000001', tests.u('a2'));
insert into public.polls (debate_id, phase, user_id, vote)
  values ('30000000-0000-0000-0000-000000000001', 'before', tests.u('a1'), 'prop');
insert into public.scores (debate_id, judge_id, speaker_id, style, content, strategy) values
  ('30000000-0000-0000-0000-000000000001', tests.u('d1'), tests.u('a1'), 30, 30, 15),
  ('30000000-0000-0000-0000-000000000002', tests.u('d1'), tests.u('a1'), 31, 31, 16);
insert into public.results (debate_id, winner_side, published_at) values
  ('30000000-0000-0000-0000-000000000001', 'prop', null),
  ('30000000-0000-0000-0000-000000000002', 'prop', now() - interval '1 hour');
insert into public.chat_messages (debate_id, user_id, text, blocked) values
  ('30000000-0000-0000-0000-000000000001', tests.u('a1'), 'fake hello', false),
  ('30000000-0000-0000-0000-000000000001', tests.u('a1'), 'fake blocked', true);
-- slow mode (T-064) looks at the last message time; make the seed rows old so it does not interfere
update public.chat_messages set at = at - interval '1 hour';
insert into public.xp_events (user_id, kind, points) values (tests.u('a1'), 'fake', 5);
insert into public.badges (id, name, description) values ('fake-badge', 'Fake', 'Fake badge');
insert into public.user_badges (user_id, badge_id) values (tests.u('a1'), 'fake-badge');
insert into public.metrics_daily (date, metric, value) values (current_date, 'fake_metric', 3);
insert into public.contact_messages (name, reply_to, message) values ('Fake', 'fake@example.invalid', 'hello');

-- ---------- structure ----------
select is((select count(*)::int from pg_tables where schemaname = 'public' and not rowsecurity), 0,
  'every public table has row level security on');
select is((select count(*)::int from pg_tables where schemaname = 'public'
  and tablename ~* '(message|follow|friend|dm)' and tablename <> 'chat_messages' and tablename <> 'contact_messages'), 0,
  'no private message, follow or friend tables');
select ok(not has_table_privilege('authenticated', 'auth.users', 'SELECT'), 'authenticated cannot read auth.users (parent email)');
select ok(not has_table_privilege('anon', 'auth.users', 'SELECT'), 'anon cannot read auth.users');
select ok(not has_column_privilege('authenticated', 'public.debates', 'meet_link', 'SELECT'), 'meet_link column is not directly selectable');
select ok(not has_column_privilege('authenticated', 'public.profiles', 'role', 'UPDATE'), 'role column cannot be updated by users');
select ok(not has_column_privilege('authenticated', 'public.profiles', 'status', 'UPDATE'), 'status column cannot be updated by users');
select ok(not has_column_privilege('authenticated', 'public.profiles', 'photo_approved', 'UPDATE'), 'photo_approved cannot be updated by users');

-- ---------- anon ----------
select tests.as_anon();
select throws_ok($$select * from public.profiles$$, '42501', null, 'anon cannot read profiles');
select throws_ok($$select * from public.families$$, '42501', null, 'anon cannot read families');
select throws_ok($$select * from public.motions$$, '42501', null, 'anon cannot read motions');
select throws_ok($$select * from public.debates$$, '42501', null, 'anon cannot read debates');
select throws_ok($$select * from public.settings$$, '42501', null, 'anon cannot read settings');
select is((select count(*)::int from public.blog_posts), 1, 'anon sees only the approved blog post');
select throws_ok($$select * from public.audit_log$$, '42501', null, 'anon cannot read audit log');
select throws_ok($$select * from public.contact_messages$$, '42501', null, 'anon cannot read contact messages');
select lives_ok($$insert into public.contact_messages (name, reply_to, message) values ('Anon', 'anon@example.invalid', 'hi')$$,
  'anon can send a contact message');
select throws_ok($$insert into public.motions (text) values ('This house is anonymous')$$, '42501', null, 'anon cannot propose a motion');
select throws_ok($$select * from public.invites$$, '42501', null, 'anon cannot read invites');
select throws_ok($$select * from public.scores$$, '42501', null, 'anon cannot read scores');
select throws_ok($$select public.get_meet_link('30000000-0000-0000-0000-000000000001')$$, '42501', null, 'anon cannot call get_meet_link');

-- ---------- student s1 ----------
select tests.as_user('a1');
select is((select count(*)::int from public.profiles where id = tests.u('a1')), 1, 's1 sees own profile');
select is((select count(*)::int from public.profiles where id = tests.u('a2')), 0, 's1 cannot see unrelated student s2');
select is((select count(*)::int from public.profiles where id = tests.u('d1')), 1, 's1 sees the mentor in a shared debate');
select is((select count(*)::int from public.profiles where id in (tests.u('b1'), tests.u('b2'))), 0, 's1 cannot see parent profiles');
select is(tests.n($q$update public.profiles set display_name = 'Student Uno' where id = tests.u('a1')$q$),
  1, 's1 can rename self');
select is(tests.n($q$update public.profiles set display_name = 'Hacked' where id = tests.u('a2')$q$),
  0, 's1 cannot rename s2');
select throws_ok($$update public.profiles set role = 'operator' where id = tests.u('a1')$$, '42501', null, 's1 cannot promote self');
select throws_ok($$update public.profiles set status = 'active' where id = tests.u('a1')$$, '42501', null, 's1 cannot change own status');
select throws_ok($$delete from public.profiles where id = tests.u('a1')$$, '42501', null, 's1 cannot delete a profile');
select is((select count(*)::int from public.families), 1, 's1 sees only own family row');
select is((select count(*)::int from public.consents), 1, 's1 sees own consent record');
select is((select count(*)::int from public.invites), 0, 's1 sees no invites');
select throws_ok($$insert into public.invites (code, issued_by) values ('STUDENTCODE', tests.u('a1'))$$, '42501', null, 's1 cannot issue invites');
select is((select count(*)::int from public.motions), 2, 's1 sees approved motion and own submission only');
select lives_ok($$insert into public.motions (text, submitted_by) values ('This house lets s1 propose', tests.u('a1'))$$, 's1 can propose a motion');
select throws_ok($$insert into public.motions (text, submitted_by) values ('This house spoofs the author', tests.u('a2'))$$, '42501', null, 's1 cannot propose as s2');
select throws_ok($$insert into public.motions (text, status, submitted_by) values ('This house approves itself', 'approved', tests.u('a1'))$$, '42501', null, 's1 cannot insert an approved motion');
select is(tests.n($q$update public.motions set status = 'approved' where id = '10000000-0000-0000-0000-000000000002'$q$),
  0, 's1 cannot approve own motion');
select is((select count(*)::int from public.dossiers), 2, 's1 sees approved dossier and own draft');
select lives_ok($$insert into public.dossiers (motion_id, author_id) values ('10000000-0000-0000-0000-000000000001', tests.u('a1'))$$, 's1 can start a dossier');
select throws_ok($$insert into public.dossiers (motion_id, author_id) values ('10000000-0000-0000-0000-000000000001', tests.u('a2'))$$, '42501', null, 's1 cannot start a dossier as s2');
select throws_ok($$update public.dossiers set status = 'approved' where id = '20000000-0000-0000-0000-000000000002'$$, '42501', null, 's1 cannot approve own dossier');
select is(tests.n($q$update public.dossiers set body_md = 'edited' where id = '20000000-0000-0000-0000-000000000002'$q$),
  1, 's1 can edit own draft dossier');
select is(tests.n($q$update public.dossiers set body_md = 'edited' where id = '20000000-0000-0000-0000-000000000001'$q$),
  0, 's1 cannot edit someone else''s dossier');
select is((select count(*)::int from public.resources), 1, 's1 sees approved resources only');
select is((select count(*)::int from public.blog_posts), 1, 's1 sees approved blog posts only');
select is((select count(*)::int from public.settings), 1, 's1 can read settings');
select is(tests.n($q$update public.settings set value = '2'$q$), 0, 's1 cannot change settings');
select is((select count(*)::int from public.debates), 2, 's1 sees the debates');
select throws_ok($$select meet_link from public.debates$$, '42501', null, 's1 cannot select meet_link directly');
select is(public.get_meet_link('30000000-0000-0000-0000-000000000001'), 'https://meet.example.invalid/one', 's1 (rostered) gets the meet link');
select throws_ok($$insert into public.debates (starts_at) values (now())$$, '42501', null, 's1 cannot schedule a debate');
select is((select count(*)::int from public.signups), 1, 's1 sees only own signup');
select lives_ok($$insert into public.signups (debate_id, user_id) values ('30000000-0000-0000-0000-000000000002', tests.u('a1'))$$, 's1 can sign up');
select throws_ok($$insert into public.signups (debate_id, user_id) values ('30000000-0000-0000-0000-000000000002', tests.u('a2'))$$, '42501', null, 's1 cannot sign up s2');
select is((select count(*)::int from public.scores), 1, 's1 sees only the score from the published result');
select is((select count(*)::int from public.scores where debate_id = '30000000-0000-0000-0000-000000000001'), 0, 's1 cannot see scores before results are published');
select throws_ok($$insert into public.scores (debate_id, judge_id, speaker_id, style, content, strategy) values ('30000000-0000-0000-0000-000000000001', tests.u('a1'), tests.u('a1'), 40, 40, 20)$$, '42501', null, 's1 cannot score themselves');
select is((select count(*)::int from public.results), 1, 's1 sees published results only');
select is((select count(*)::int from public.polls), 1, 's1 sees own poll vote');
-- T-065: votes go only through debate_poll_cast (timing rules live there); a direct insert is refused.
select throws_ok($$insert into public.polls (debate_id, phase, user_id, vote) values ('30000000-0000-0000-0000-000000000001', 'after', tests.u('a1'), 'opp')$$, '42501', null, 's1 cannot write a poll vote directly (only through debate_poll_cast)');
select throws_ok($$insert into public.polls (debate_id, phase, user_id, vote) values ('30000000-0000-0000-0000-000000000001', 'after', tests.u('a2'), 'opp')$$, '42501', null, 's1 cannot vote as s2');
select is((select count(*)::int from public.chat_messages), 1, 's1 (chat consent on) sees unblocked chat only');
select lives_ok($$insert into public.chat_messages (debate_id, user_id, text) values ('30000000-0000-0000-0000-000000000001', tests.u('a1'), 'fake hi')$$, 's1 can chat when allowed');
select throws_ok($$insert into public.chat_messages (debate_id, user_id, text) values ('30000000-0000-0000-0000-000000000002', tests.u('a1'), 'fake late')$$, '42501', null, 's1 cannot chat in a locked debate');
select throws_ok($$insert into public.chat_messages (debate_id, user_id, text) values ('30000000-0000-0000-0000-000000000001', tests.u('a2'), 'fake spoof')$$, '42501', null, 's1 cannot chat as s2');
select is((select count(*)::int from public.xp_events), 5, 's1 sees own XP (fake row, debate XP from the published fixture result, and sign-up awards)');
select throws_ok($$insert into public.xp_events (user_id, kind, points) values (tests.u('a1'), 'cheat', 999)$$, '42501', null, 's1 cannot award own XP');
select is((select count(*)::int from public.user_badges), 1, 's1 sees own badges');
select lives_ok($$insert into public.topic_votes (motion_id, user_id) values ('10000000-0000-0000-0000-000000000001', tests.u('a1'))$$, 's1 can vote for a topic');
select lives_ok($$select public.submit_report('dossier', '20000000-0000-0000-0000-000000000001', 'other', 'fake')$$, 's1 can report a published item (T-091: reports go through submit_report; direct inserts are closed)');
select is((select count(*)::int from public.reports), 1, 's1 sees own report');
select is((select count(*)::int from public.audit_log), 0, 's1 sees no audit log');
select is((select count(*)::int from public.metrics_daily), 0, 's1 sees no metrics');
select is((select count(*)::int from public.contact_messages), 0, 's1 sees no contact messages');

-- ---------- other student s2 ----------
select tests.as_user('a2');
select is((select count(*)::int from public.profiles where id = tests.u('a1')), 0, 's2 cannot see s1 profile');
select is((select count(*)::int from public.families), 1, 's2 sees only own family');
select is((select count(*)::int from public.consents), 0, 's2 cannot see s1 consent');
select is((select count(*)::int from public.scores), 0, 's2 sees no scores of others');
select is((select count(*)::int from public.xp_events where user_id = tests.u('a1')), 0, 's2 cannot see s1 XP');
select is((select count(*)::int from public.polls), 0, 's2 cannot see s1 poll');
select is((select count(*)::int from public.signups), 1, 's2 sees only own signup');
select is((select count(*)::int from public.chat_messages), 0, 's2 (chat consent off) sees no chat');
select throws_ok($$insert into public.chat_messages (debate_id, user_id, text) values ('30000000-0000-0000-0000-000000000001', tests.u('a2'), 'fake no consent')$$, '42501', null, 's2 cannot chat without consent');
select is(public.get_meet_link('30000000-0000-0000-0000-000000000001'), null, 's2 (not rostered) gets no meet link');
select is((select count(*)::int from public.reports), 0, 's2 cannot see s1 report');
select is((select count(*)::int from public.dossiers where id = '20000000-0000-0000-0000-000000000003'), 1, 's2 sees own draft dossier');
select is((select count(*)::int from public.dossiers where id = '20000000-0000-0000-0000-000000000002'), 0, 's2 cannot see s1 draft dossier');

-- ---------- parent p1 ----------
select tests.as_user('b1');
select is((select count(*)::int from public.profiles where id in (tests.u('b1'), tests.u('a1'))), 2, 'p1 sees self and own child');
select is((select count(*)::int from public.profiles where id in (tests.u('a2'), tests.u('b2'))), 0, 'p1 cannot see another family');
select is((select count(*)::int from public.families), 1, 'p1 sees own family row');
select is((select count(*)::int from public.consents), 1, 'p1 sees own consent record');
select is(tests.n($q$update public.families set consent_scope = '{"photo": false, "chat": false, "leaderboard": false}' where parent_id = tests.u('b1')$q$),
  1, 'p1 can change own child consent');
select is(tests.n($q$update public.families set consent_scope = '{"photo": true, "chat": true, "leaderboard": true}' where parent_id = tests.u('b2')$q$),
  0, 'p1 cannot change another family consent');
select is((select count(*)::int from public.xp_events), 5, 'p1 sees own child XP (includes debate XP and sign-up XP)');
select is((select count(*)::int from public.scores), 1, 'p1 sees own child score once published');
select is((select count(*)::int from public.chat_messages), 0, 'p1 sees no debate chat');
select throws_ok($$insert into public.motions (text, submitted_by) values ('This house is a parent motion', tests.u('b1'))$$, '42501', null, 'parents cannot propose motions');
select throws_ok($$select * from auth.users$$, '42501', null, 'p1 cannot read auth.users');

-- ---------- mentor m1 ----------
select tests.as_user('d1');
select is((select count(*)::int from public.profiles where id = tests.u('a1')), 1, 'm1 sees the rostered student');
select is((select count(*)::int from public.profiles where id = tests.u('a2')), 0, 'm1 does not see unrostered students');
select is(public.get_meet_link('30000000-0000-0000-0000-000000000001'), 'https://meet.example.invalid/one', 'm1 (assigned) gets the meet link');
select is((select count(*)::int from public.scores where judge_id = tests.u('d1')), 2, 'm1 sees own scores');
select throws_ok($$insert into public.scores (debate_id, judge_id, speaker_id, style, content, strategy) values ('30000000-0000-0000-0000-000000000001', tests.u('d1'), tests.u('a2'), 20, 20, 10)$$, '42501', null, 'm1 cannot insert a score directly (T-070: scoring goes through judge_submit_score)');
select throws_ok($$insert into public.scores (debate_id, judge_id, speaker_id, style, content, strategy) values ('30000000-0000-0000-0000-000000000001', tests.u('c1'), tests.u('a2'), 20, 20, 10)$$, '42501', null, 'm1 cannot score as someone else');
select is((select count(*)::int from public.families), 0, 'm1 sees no families');
select is((select count(*)::int from public.invites), 0, 'm1 sees no invites');
select is((select count(*)::int from public.polls), 0, 'm1 sees no individual poll votes');
select is(tests.n($q$update public.motions set status = 'approved' where id = '10000000-0000-0000-0000-000000000003'$q$),
  0, 'm1 cannot approve a motion');
select lives_ok($$insert into public.motions (text, submitted_by) values ('This house lets mentors propose', tests.u('d1'))$$, 'm1 can propose a motion');

-- ---------- council c1 ----------
select tests.as_user('c1');
select is((select count(*)::int from public.profiles), 7, 'c1 sees every profile');
select is((select count(*)::int from public.families), 0, 'c1 sees no family or consent rows');
select is((select count(*)::int from public.consents), 0, 'c1 sees no consent records');
select throws_ok($$select * from auth.users$$, '42501', null, 'c1 cannot read parent email (auth.users)');
select lives_ok($$select public.issue_invite()$$, 'c1 can issue an invite');
select is((select count(*)::int from public.invites), 2, 'c1 sees invites');
select is(tests.n($q$update public.motions set status = 'approved', approved_by = tests.u('c1') where id = '10000000-0000-0000-0000-000000000002'$q$),
  1, 'c1 can approve a student motion');
select is(tests.n($q$update public.motions set status = 'approved', approved_by = tests.u('c1') where id = '10000000-0000-0000-0000-000000000004'$q$),
  0, 'c1 cannot approve own motion');
select is(tests.n($q$update public.dossiers set status = 'approved', approved_by = tests.u('c1') where id = '20000000-0000-0000-0000-000000000004'$q$),
  0, 'c1 cannot approve own dossier');
select is(tests.n($q$update public.dossiers set status = 'approved', approved_by = tests.u('c1') where id = '20000000-0000-0000-0000-000000000003'$q$),
  1, 'c1 can approve a student dossier');
select is((select count(*)::int from public.scores), 2, 'c1 sees all scores');
select is((select count(*)::int from public.results), 2, 'c1 sees unpublished results');
select lives_ok($$insert into public.debates (starts_at, meet_link) values (now() + interval '7 days', 'https://meet.google.com/new-test-abc')$$, 'c1 can schedule a debate');
select is(public.get_meet_link('30000000-0000-0000-0000-000000000001'), 'https://meet.example.invalid/one', 'c1 gets the meet link');
select is((select count(*)::int from public.chat_messages), 3, 'c1 sees blocked chat too');
select is(tests.n($q$update public.chat_messages set blocked = true where text = 'fake hello'$q$),
  1, 'c1 can block a chat message');
select throws_ok($$update public.profiles set status = 'suspended' where id = tests.u('a1')$$, '42501', null, 'c1 cannot suspend an account');
select throws_ok($$delete from public.profiles where id = tests.u('a1')$$, '42501', null, 'c1 cannot delete an account');
select is((select count(*)::int from public.audit_log), 0, 'c1 cannot read the audit log');
select is((select count(*)::int from public.metrics_daily), 1, 'c1 sees aggregate metrics');
select is((select count(*)::int from public.contact_messages), 0, 'c1 cannot read contact messages');
select is(tests.n($q$update public.settings set value = '3'$q$), 0, 'c1 cannot change settings');
select is((select count(*)::int from public.reports), 1, 'c1 sees reports');

-- ---------- operator o1 ----------
select tests.as_user('e1');
select is((select count(*)::int from public.profiles), 7, 'o1 sees every profile');
select is((select count(*)::int from public.families), 2, 'o1 sees families');
select is((select count(*)::int from public.consents), 1, 'o1 sees consents');
select lives_ok($$insert into public.motions (text, submitted_by) values ('This house is an operator motion', tests.u('e1'))$$, 'o1 can propose a motion');
select is(tests.n($q$update public.motions set status = 'approved', approved_by = tests.u('e1') where submitted_by = tests.u('e1')$q$),
  0, 'o1 cannot approve own item');
select ok((select count(*)::int from public.audit_log) >= 1, 'o1 can read the audit log');
select ok((select count(*)::int from public.contact_messages) >= 1, 'o1 can read contact messages');
select is(tests.n($q$update public.settings set value = '4' where key = 'test.setting'$q$),
  1, 'o1 can change settings');
select throws_ok($$select * from auth.users$$, '42501', null, 'o1 reads parent contact only through server tools, not the table');
select is(public.get_meet_link('30000000-0000-0000-0000-000000000002'), 'https://meet.example.invalid/two', 'o1 gets the meet link');

select tests.as_owner();
select * from finish();
rollback;
