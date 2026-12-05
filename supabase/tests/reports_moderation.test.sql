-- T-046d pgTAP: reports inbox, dismiss, hide (soft, reversible), mute (24 hours at most),
-- escalate (required for the always-escalate list), case notes, "Hidden by council" review,
-- reporter thank-you, and what the council may NOT do. Fake data only.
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
-- Runs a statement and says whether it was refused, did nothing, or changed rows.
create function tests.try(q text) returns text language plpgsql as $$
declare n int;
begin
  execute q;
  get diagnostics n = row_count;
  return case when n = 0 then 'no rows' else 'changed ' || n end;
exception when others then
  return 'refused';
end $$;
create function tests.act(a text, open_only boolean default false) returns bigint language sql security definer as
  $$ select id from public.report_actions where action = a and (not open_only or reviewed_at is null) order by id desc limit 1 $$;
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
from unnest(array['d1','d2','a1','e1','e2','e3']) as x;
insert into public.profiles (id, role, status, display_name, grade) values
  (tests.u('d1'), 'council', 'active', 'Council One', 11),
  (tests.u('d2'), 'council', 'active', 'Council Two', 12),
  (tests.u('a1'), 'operator', 'active', 'Operator One', null),
  (tests.u('e1'), 'student', 'active', 'Student One', 9),
  (tests.u('e2'), 'student', 'active', 'Student Two', 9),
  (tests.u('e3'), 'student', 'active', 'Student Three', 9);

insert into public.motions (id, text, status, submitted_by) values
  ('00000000-0000-0000-0000-00000000a001', 'This house would ban homework', 'approved', tests.u('e1')),
  ('00000000-0000-0000-0000-00000000a002', 'This house would pay students to study', 'approved', tests.u('d1'));
insert into public.debates (id, motion_id, starts_at, meet_link, status, chat_locked) values
  ('00000000-0000-0000-0000-00000000d001', '00000000-0000-0000-0000-00000000a001', now(), 'https://meet.example.invalid/one', 'live', false);
insert into public.chat_messages (id, debate_id, user_id, text) values
  ('00000000-0000-0000-0000-00000000f001', '00000000-0000-0000-0000-00000000d001', tests.u('e1'), 'fake rude message');
insert into public.reports (id, item_type, item_id, reporter_id, reason, category) values
  ('00000000-0000-0000-0000-0000000e0001', 'motion', '00000000-0000-0000-0000-00000000a001', tests.u('e2'), 'seems off', 'rude'),
  ('00000000-0000-0000-0000-0000000e0002', 'chat_message', '00000000-0000-0000-0000-00000000f001', tests.u('e2'), 'rude chat', 'rude'),
  ('00000000-0000-0000-0000-0000000e0003', 'motion', '00000000-0000-0000-0000-00000000a001', tests.u('e2'), 'shares a phone number', 'personal_data'),
  ('00000000-0000-0000-0000-0000000e0004', 'motion', '00000000-0000-0000-0000-00000000a002', tests.u('e2'), 'spam', 'spam'),
  ('00000000-0000-0000-0000-0000000e0005', 'motion', '00000000-0000-0000-0000-00000000a001', tests.u('e3'), 'duplicate', 'spam');

-- 1. Who can use it
select tests.as_user('e2');
select throws_ok($$select * from public.reports_inbox(null)$$, '42501', null, 'a student cannot open the inbox');
select throws_ok($$select public.report_dismiss('00000000-0000-0000-0000-0000000e0001', 'no')$$, '42501', null, 'a student cannot dismiss');
select tests.as_user('d1', 'aal1');
select throws_ok($$select * from public.reports_inbox(null)$$, '42501', null, 'council without the authenticator app cannot open the inbox');

-- 2. The inbox
select tests.as_user('d1');
select is((select count(*)::int from public.reports_inbox(null)), 5, 'the council sees all reports');
select is((select reporter_name from public.reports_inbox(null) where id = '00000000-0000-0000-0000-0000000e0001'), null,
  'UX review (safety): the inbox does not name the reporter to the council');
select is((select item_text from public.reports_inbox(null) where id = '00000000-0000-0000-0000-0000000e0002'), 'fake rude message',
  'the inbox shows the reported text');
select is((select must_escalate from public.reports_inbox(null) where id = '00000000-0000-0000-0000-0000000e0003'), true,
  'a personal-data report is marked must-escalate');
select is((select must_escalate from public.reports_inbox(null) where id = '00000000-0000-0000-0000-0000000e0001'), false, 'a rude report is not');

-- 3. Dismiss needs a reason
select throws_ok($$select public.report_dismiss('00000000-0000-0000-0000-0000000e0005', '')$$, '22023', null, 'dismiss needs a reason');
select lives_ok($$select public.report_dismiss('00000000-0000-0000-0000-0000000e0005', 'Same as the other report, already handled.')$$, 'dismiss');
select is((select status::text from public.reports where id = '00000000-0000-0000-0000-0000000e0005'), 'dismissed', 'report is dismissed');
select throws_ok($$select public.report_dismiss('00000000-0000-0000-0000-0000000e0005', 'again')$$, 'P0001', null, 'a closed report cannot be dismissed again');

-- 4. Hide
select throws_ok($$select public.report_hide('00000000-0000-0000-0000-0000000e0001', '')$$, '22023', null, 'hide needs a reason');
select throws_ok($$select public.report_hide('00000000-0000-0000-0000-0000000e0003', 'Shows a number')$$, '42501', null,
  'the always-escalate list cannot be hidden by the council alone');
select throws_ok($$select public.report_dismiss('00000000-0000-0000-0000-0000000e0003', 'Looks fine')$$, '42501', null,
  'the always-escalate list cannot be dismissed by the council');
select throws_ok($$select public.report_hide('00000000-0000-0000-0000-0000000e0004', 'Mine')$$, '42501', null,
  'no hiding your own item');
select lives_ok($$select public.report_hide('00000000-0000-0000-0000-0000000e0001', 'Breaks the kindness rule.')$$, 'hide a motion');
reset role;
select is((select status::text from public.motions where id = '00000000-0000-0000-0000-00000000a001'), 'hidden', 'the motion is hidden');
select is((select status::text from public.reports where id = '00000000-0000-0000-0000-0000000e0001'), 'actioned', 'report is actioned');
select tests.as_user('e2');
select is((select count(*)::int from public.motions where id = '00000000-0000-0000-0000-00000000a001'), 0, 'others no longer see it');
select tests.as_user('e1');
select is((select count(*)::int from public.motions where id = '00000000-0000-0000-0000-00000000a001'), 1, 'the author still sees it');
select tests.as_user('d2');
select is((select count(*)::int from public.motions where id = '00000000-0000-0000-0000-00000000a001'), 1, 'the council still sees it');
-- undo: only the person who hid it
select throws_ok($$select public.report_restore('00000000-0000-0000-0000-0000000e0001')$$, '42501', null, 'another member cannot undo the hide');
select tests.as_user('d1');
select lives_ok($$select public.report_restore('00000000-0000-0000-0000-0000000e0001')$$, 'the same member undoes within 24 hours');
reset role;
select is((select status::text from public.motions where id = '00000000-0000-0000-0000-00000000a001'), 'approved', 'the motion is back');
select tests.as_user('d1');
select public.report_hide('00000000-0000-0000-0000-0000000e0001', 'Hiding again after a closer look.');
reset role;
update public.report_actions set created_at = now() - interval '25 hours' where action = 'hide';
select tests.as_user('d1');
select throws_ok($$select public.report_restore('00000000-0000-0000-0000-0000000e0001')$$, 'P0001', null, 'undo is refused after 24 hours');

-- 5. Mute
select throws_ok($$select public.report_mute('00000000-0000-0000-0000-0000000e0002', 4, '')$$, '22023', null, 'mute needs a reason');
select throws_ok($$select public.report_mute('00000000-0000-0000-0000-0000000e0002', 48, 'Too long')$$, '22023', null, 'mute is 24 hours at most');
select throws_ok($$select public.report_mute('00000000-0000-0000-0000-0000000e0001', 4, 'Not chat')$$, '22023', null, 'only chat items can be muted');
select lives_ok($$select public.report_mute('00000000-0000-0000-0000-0000000e0002', 4, 'Rude in chat.')$$, 'mute');
reset role;
select is((select count(*)::int from public.chat_mutes where user_id = tests.u('e1') and until <= now() + interval '24 hours'), 1, 'the mute is recorded and short');
select tests.as_user('e1');
select is(public.is_muted('00000000-0000-0000-0000-00000000d001'), true, 'the user is muted in that debate');
select is(public.is_muted(gen_random_uuid()), false, 'not muted in other debates');
reset role;
update public.chat_mutes set until = now() - interval '1 minute';
select tests.as_user('e1');
select is(public.is_muted('00000000-0000-0000-0000-00000000d001'), false, 'an expired mute no longer applies');
select tests.as_user('d1');
select lives_ok($$select public.report_mute('00000000-0000-0000-0000-0000000e0002', 24, 'Again.')$$, 'a second mute is allowed');
select tests.as_user('e1');
select is(public.is_muted('00000000-0000-0000-0000-00000000d001'), true, 'muted again');
select is((select count(*)::int from pg_policies where tablename = 'chat_messages' and policyname = 'chat_insert'
  and with_check ilike '%is_muted%'), 1, 'the chat insert policy checks the mute');

-- 6. Escalate
select tests.as_user('d2');
select throws_ok($$select public.report_escalate('00000000-0000-0000-0000-0000000e0003', '')$$, '22023', null, 'escalate needs a note');
select lives_ok($$select public.report_escalate('00000000-0000-0000-0000-0000000e0003', 'Phone number in a motion.')$$, 'escalate');
select is((select status::text from public.reports where id = '00000000-0000-0000-0000-0000000e0003'), 'actioned', 'escalated reports leave the open list');
reset role;
select is((select count(*)::int from public.staff_notices where kind = 'escalated_report'), 1, 'the operator gets a notice');
select is((select body from public.staff_notices where kind = 'escalated_report'), 'A council member escalated a report for your decision.', 'the notice holds no text or names');
select tests.as_user('d2');
select throws_ok($$select public.report_restore('00000000-0000-0000-0000-0000000e0003')$$, 'P0001', null, 'nothing to undo on an escalated report');

-- 7. Case notes
select throws_ok($$select public.report_note_add('00000000-0000-0000-0000-0000000e0001', '')$$, '22023', null, 'an empty note is refused');
select lives_ok($$select public.report_note_add('00000000-0000-0000-0000-0000000e0001', 'Second report about this author this week.')$$, 'add a note');
select is((select count(*)::int from public.report_notes_for('00000000-0000-0000-0000-0000000e0001')), 1, 'the council reads notes');
select tests.as_user('e2');
select throws_ok($$select * from public.report_notes_for('00000000-0000-0000-0000-0000000e0001')$$, '42501', null, 'a student cannot read notes');
select throws_ok($$select * from public.report_notes$$, '42501', null, 'notes are not readable directly');

-- 8. Reporter thank-you: no outcome shared
select is((select count(*)::int from public.my_reports()), 4, 'the reporter sees their own reports');
select is((select count(*)::int from public.my_reports() where looked_at), 3, 'only reports the council has acted on are marked as looked at');
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'my_reports' and pg_get_function_result(p.oid) ~* '(status|outcome|reason)'), 0, 'no outcome column is returned to the reporter');
select tests.as_user('e3');
select is((select count(*)::int from public.my_reports()), 1, 'another reporter sees only their own');

-- 9. Operator review: "Hidden by council"
select tests.as_user('d1');
select throws_ok($$select * from public.hidden_by_council()$$, '42501', null, 'council cannot open the operator review list');
select tests.as_user('a1');
select is((select count(*)::int from public.hidden_by_council()), 3, 'the operator sees the open hide and both mutes (the undone hide is not listed)');
select lives_ok($$select public.hidden_review(tests.act('mute'), 'confirm')$$, 'confirm a mute');
select is((select count(*)::int from public.hidden_by_council()), 2, 'a reviewed row leaves the list');
select tests.as_user('d1');
select throws_ok($$select public.hidden_review(1, 'restore')$$, '42501', null, 'council cannot review its own hides');
-- no decision for 7 days: the operator gets a reminder, once
reset role;
update public.report_actions set created_at = now() - interval '8 days' where action = 'mute';
select tests.as_user('a1');
select is(public.flag_stale_hides(), 1, 'one reminder for the mute waiting over 7 days');
select is(public.flag_stale_hides(), 0, 'no repeat reminders');
select lives_ok($$select public.hidden_review(tests.act('hide', true), 'restore')$$, 'the operator can restore a hidden item');
reset role;
select is((select status::text from public.motions where id = '00000000-0000-0000-0000-00000000a001'), 'approved', 'a restored motion is visible again');

-- 10. What the council may NOT do
select tests.as_user('d1');
select is(tests.try($$update public.profiles set status = 'suspended' where id = tests.u('e1')$$), 'refused', 'council cannot suspend');
select is(tests.try($$delete from public.motions where id = '00000000-0000-0000-0000-00000000a002'$$), 'refused', 'council cannot delete content');
select is(tests.try($$delete from public.profiles where id = tests.u('e1')$$), 'refused', 'council cannot remove an account');
select is(tests.try($$update public.profiles set display_name = 'x' where id = tests.u('e1')$$), 'no rows', 'council cannot edit another profile');
select is((select count(*)::int from public.families), 0, 'council reads no family rows');
select is((select count(*)::int from public.contact_messages), 0, 'council reads no contact messages');
select is(tests.try($$update public.reports set status = 'dismissed' where id = '00000000-0000-0000-0000-0000000e0001'$$), 'refused',
  'reports cannot be changed except through the audited functions');

select * from finish();
rollback;
