-- T-093f pgTAP: settings editor with ranges and history, versioned legal text (two adults publish),
-- re-consent flag and grace lock, filter removals. Fake data only.
begin;
select no_plan();

create schema tests;
grant usage on schema tests to public;
create function tests.u(t text) returns uuid language sql immutable as
  $$ select ('00000000-0000-0000-0000-0000000000' || t)::uuid $$;
create function tests.as_user(t text, aal text default 'aal2') returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', tests.u(t), 'role', 'authenticated', 'aal', aal)::text, true);
  perform set_config('request.jwt.claim.sub', tests.u(t)::text, true);
  execute 'set local role authenticated';
end $$;
grant execute on all functions in schema tests to public;

delete from public.staff_seats;
delete from public.families;
delete from public.settings;
delete from public.profiles;
delete from auth.users;

insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at)
select tests.u(x), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', x || '@example.invalid', now()
from unnest(array['31','32','41','51','52','71','72']) as x;
insert into public.profiles (id, role, status, display_name, grade)
select tests.u(x),
  case when x in ('51','52') then 'operator' when x = '41' then 'council' when x in ('71','72') then 'parent' else 'student' end::public.user_role,
  'active', 'Person ' || x, case when x in ('31','32') then 10 end
from unnest(array['31','32','41','51','52','71','72']) as x;
insert into public.staff_seats (profile_id, seat) values (tests.u('51'), 'operator'), (tests.u('52'), 'deputy');
insert into public.families (parent_id, child_id, consented_at, consent_version) values
  (tests.u('71'), tests.u('31'), now() - interval '60 days', 'pc-1'),
  (tests.u('72'), tests.u('32'), now() - interval '60 days', 'pc-1');

-- ---------- settings editor ----------
select tests.as_user('41');
select throws_ok($$select * from public.operator_settings_list()$$, '42501', null, 'council cannot open the settings editor');
select throws_ok($$select public.operator_set_setting('retention.chat_days', '30'::jsonb, 'shorter for now')$$, '42501', null, 'council cannot change settings here');
select tests.as_user('51', 'aal1');
select throws_ok($$select * from public.operator_settings_list()$$, '42501', null, 'no authenticator, no editor');
select tests.as_user('51');
select ok((select count(*) from public.operator_settings_list()) >= 15, 'the list shows every catalogued setting');
select is((select (value #>> '{}')::int from public.operator_settings_list() where key = 'retention.chat_days'), 90, 'a missing row shows the default');
select throws_ok($$select public.operator_set_setting('retention.chat_days', '3'::jsonb, 'too short a time')$$, '22023', null, 'below the range is refused');
select throws_ok($$select public.operator_set_setting('retention.chat_days', '"30"'::jsonb, 'text is not a number')$$, '22023', null, 'text is refused');
select throws_ok($$select public.operator_set_setting('reports.autohide_after', '1'::jsonb, 'hide on one report')$$, '22023', null, 'auto hide never goes below 2');
select throws_ok($$select public.operator_set_setting('not.a.setting', '5'::jsonb, 'unknown key here')$$, '22023', null, 'unknown key refused');
select throws_ok($$select public.operator_set_setting('retention.chat_days', '30'::jsonb, '')$$, 'P0001', null, 'a reason is required');
select public.operator_set_setting('retention.chat_days', '30'::jsonb, 'Shorter chat retention agreed');
select is((select (value #>> '{}')::int from public.operator_settings_list() where key = 'retention.chat_days'), 30, 'the change is saved');
select public.operator_set_setting('retention.chat_days', '45'::jsonb, 'Lawyer prefers 45 days');
select is((select count(*)::int from public.settings_history_list('retention.chat_days', 50)), 2, 'every change is in the history');
select is((select reason from public.settings_history_list('retention.chat_days', 50) limit 1), 'Lawyer prefers 45 days', 'with its reason');
select is((select (old_value #>> '{}')::int from public.settings_history_list('retention.chat_days', 50) limit 1), 30, 'and the old value');
reset role;
select throws_ok($$update public.settings_history set reason = 'edited'$$, '42501', null, 'history cannot be edited');
select tests.as_user('41');
select throws_ok($$select * from public.settings_history_list(null, 10)$$, '42501', null, 'council cannot read the history');

-- ---------- legal documents ----------
select tests.as_user('41');
select throws_ok($$select public.legal_draft_save('privacy', 'Fake privacy text', false)$$, '42501', null, 'council cannot draft');
select tests.as_user('51');
select is(public.legal_draft_save('parent_consent', E'Line one\nLine two', true), 1, 'a first draft is version 1');
select is((select count(*)::int from public.legal_current('parent_consent')), 0, 'a draft is not public');
select throws_ok($$select public.legal_publish('parent_consent')$$, '42501', null, 'the drafter cannot publish alone');
select tests.as_user('41');
select throws_ok($$select public.legal_publish('parent_consent')$$, '42501', null, 'council cannot publish');
select tests.as_user('52');
select is(public.legal_publish('parent_consent'), 1, 'the other adult publishes');
select is((select body from public.legal_current('parent_consent')), E'Line one\nLine two', 'the public page shows version 1');
reset role;
select is((select count(*)::int from public.staff_mail_queue where template = 'consent_review'), 0, 'version 1 flags nobody');
select throws_ok($$update public.legal_documents set body = 'changed' where kind = 'parent_consent'$$, '42501', null, 'a published version cannot change');
select throws_ok($$delete from public.legal_documents where kind = 'parent_consent'$$, '42501', null, 'or be deleted');
set local role anon;
select is((select count(*)::int from public.legal_current('parent_consent')), 1, 'anyone can read the current text');
select throws_ok($$select * from public.legal_versions('parent_consent')$$, '42501', null, 'but not the version list');
reset role;

-- version 2: not material, then it does not flag anyone
select tests.as_user('52');
select is(public.legal_draft_save('parent_consent', E'Line one\nLine two\nLine three', false), 2, 'second draft is version 2');
select tests.as_user('51');
select public.legal_publish('parent_consent');
reset role;
select is((select count(*)::int from public.staff_mail_queue where template = 'consent_review'), 0, 'a small change flags nobody');

-- diff
select tests.as_user('51');
select is((select count(*)::int from public.legal_diff('parent_consent', 1, 2) where change = 'added'), 1, 'diff shows one added line');
select is((select line from public.legal_diff('parent_consent', 1, 2) where change = 'added'), 'Line three', 'and which one');

-- version 3: material, flags both families
select public.legal_draft_save('parent_consent', E'Line one\nLine two changed\nLine three', true);
select tests.as_user('52');
select is(public.legal_publish('parent_consent'), 3, 'a material version is published');
select is((select count(*)::int from public.legal_diff('parent_consent', 2, 3) where change = 'removed'), 1, 'diff shows the removed line');
reset role;
select is((select count(*)::int from public.staff_mail_queue where template = 'consent_review'), 2, 'both parents are told to review');
select tests.as_user('71');
select is((select count(*)::int from public.reconsent_pending()), 1, 'the parent sees one child to review');
select ok((select days_left from public.reconsent_pending()) between 13 and 14, 'with about 14 days left');
select tests.as_user('31');
select throws_ok($$select * from public.reconsent_pending()$$, '42501', null, 'a child cannot call it');
select tests.as_user('51');
select is((public.reconsent_overview())->>'flagged', '2', 'the Operator sees two flagged families');

-- grace: nothing locks early, then both lock after the grace
reset role;
select is(public.reconsent_enforce(now() + interval '5 days'), 0, 'nothing locks inside the grace period');
select is((select status::text from public.profiles where id = tests.u('31')), 'active', 'the child still works');
-- the parent of child 31 reviews in time
select tests.as_user('71');
update public.families set consented_at = now(), consent_version = 'pc-3' where child_id = tests.u('31');
select is((select count(*)::int from public.reconsent_pending()), 0, 'reviewing clears the flag');
reset role;
select is(public.reconsent_enforce(now() + interval '15 days'), 1, 'after the grace only the family that did not review is locked');
select is((select status::text from public.profiles where id = tests.u('32')), 'suspended', 'that child is locked');
select is((select status::text from public.profiles where id = tests.u('31')), 'active', 'the other child still works');
select is((select count(*)::int from public.staff_mail_queue where template = 'account_locked'), 1, 'the parent is told about the lock');
select tests.as_user('72');
update public.families set consented_at = now(), consent_version = 'pc-3' where child_id = tests.u('32');
reset role;
select is((select status::text from public.profiles where id = tests.u('32')), 'active', 'the lock lifts when the parent reviews');
select is((select count(*)::int from public.account_locks where profile_id = tests.u('32')), 0, 'and the lock record is gone');

-- another kind of lock is not lifted by a consent save
update public.profiles set status = 'suspended' where id = tests.u('31');
insert into public.account_locks (profile_id, reason) values (tests.u('31'), 'Rule breaking, see the account page');
select tests.as_user('71');
update public.families set consented_at = now() where child_id = tests.u('31');
reset role;
select is((select status::text from public.profiles where id = tests.u('31')), 'suspended', 'a conduct lock stays');

-- ---------- filter removals ----------
insert into public.word_filter (word) values ('fakeword');
insert into public.blocked_domains (domain) values ('bad.example');
select tests.as_user('41');
select throws_ok($$select * from public.operator_filter_list()$$, '42501', null, 'council cannot see the removal list');
select throws_ok($$select public.operator_filter_remove('word', 'fakeword', 'a fair reason')$$, '42501', null, 'council cannot remove');
select tests.as_user('51');
select is((select count(*)::int from public.operator_filter_list()), 2, 'the Operator sees both lists');
select throws_ok($$select public.operator_filter_remove('word', 'fakeword', '')$$, 'P0001', null, 'a reason is required');
select public.operator_filter_remove('word', 'fakeword', 'It blocks a normal word');
select public.operator_filter_remove('domain', 'bad.example', 'Site was cleaned up');
select is((select count(*)::int from public.operator_filter_list()), 0, 'both removed');
select throws_ok($$select public.operator_filter_remove('word', 'fakeword', 'already gone now')$$, 'P0002', null, 'removing twice is refused');

select * from finish();
rollback;
