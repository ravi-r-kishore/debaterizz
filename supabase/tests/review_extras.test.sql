-- T-046c pgTAP: section comments, "Fix typos" council edit (marked, reversible by the author),
-- escalation that locks an item against the council. Fake data only.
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
from unnest(array['d1','d2','a1','e1','e2']) as x;
insert into public.profiles (id, role, status, display_name, grade) values
  (tests.u('d1'), 'council', 'active', 'Council One', 11),
  (tests.u('d2'), 'council', 'active', 'Council Two', 12),
  (tests.u('a1'), 'operator', 'active', 'Operator One', null),
  (tests.u('e1'), 'student', 'active', 'Student One', 9),
  (tests.u('e2'), 'student', 'active', 'Student Two', 9);

insert into public.motions (id, text, status, submitted_by) values
  ('00000000-0000-0000-0000-00000000a001', 'This house would ban homework', 'approved', tests.u('e1'));
insert into public.dossiers (id, motion_id, body_md, status, author_id) values
  ('00000000-0000-0000-0000-00000000c001', '00000000-0000-0000-0000-00000000a001',
   E'## Case\nHomework is tihs bad for sleep and health of every child in school.', 'draft', tests.u('e1')),
  ('00000000-0000-0000-0000-00000000c002', '00000000-0000-0000-0000-00000000a001',
   E'## Case\nSecond dossier text that stays as it was written by the author.', 'draft', tests.u('d1'));

select tests.as_user('e1');
select public.submit_for_review('dossier', '00000000-0000-0000-0000-00000000c001');
select tests.as_user('d1');
select public.submit_for_review('dossier', '00000000-0000-0000-0000-00000000c002');
reset role;

-- ids as psql variables are not available, so look them up in each statement.
-- 1. Comments
select tests.as_user('e2');
select throws_ok(format($$select public.review_comment_add(%L, 'Case', 'Nice')$$,
  (select id from public.review_items where item_id = '00000000-0000-0000-0000-00000000c001')),
  '42501', null, 'a student cannot comment as a reviewer');

select tests.as_user('d2');
select lives_ok(format($$select public.review_comment_add(%L, 'Case', 'Add a source for the sleep claim, please.')$$,
  (select id from public.review_items where item_id = '00000000-0000-0000-0000-00000000c001')), 'a council member comments on a section');
select throws_ok(format($$select public.review_comment_add(%L, 'Case', '')$$,
  (select id from public.review_items where item_id = '00000000-0000-0000-0000-00000000c001')),
  '22023', null, 'an empty comment is refused');
select throws_ok(format($$select public.review_comment_add(%L, 'Case', %L)$$,
  (select id from public.review_items where item_id = '00000000-0000-0000-0000-00000000c001'), repeat('x', 301)),
  '22023', null, 'a long comment is refused');
select is((select count(*)::int from public.review_comments_for_item(
  (select id from public.review_items where item_id = '00000000-0000-0000-0000-00000000c001'))), 1, 'the council reads the item comments');

select tests.as_user('d1');
select throws_ok(format($$select public.review_comment_add(%L, 'Case', 'Mine')$$,
  (select id from public.review_items where item_id = '00000000-0000-0000-0000-00000000c002')),
  '42501', null, 'no comments on your own item');

-- the author sees comments in kind wording, with no reviewer identity
select tests.as_user('e1');
select is((select count(*)::int from public.my_dossier_feedback('00000000-0000-0000-0000-00000000c001')), 1, 'the author sees the comment');
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'my_dossier_feedback' and pg_get_function_result(p.oid) ilike '%reviewer%'), 0,
  'feedback result has no reviewer column');
select tests.as_user('e2');
select is((select count(*)::int from public.my_dossier_feedback('00000000-0000-0000-0000-00000000c001')), 0, 'another student sees nothing');
select throws_ok($$select * from public.review_comments$$, '42501', null, 'the comments table is not readable directly');

-- 2. Fix typos
select tests.as_user('e1');
select throws_ok(format($$select public.review_fix_typos(%L, 'x')$$,
  (select id from public.review_items where item_id = '00000000-0000-0000-0000-00000000c001')),
  '42501', null, 'the author cannot use the council edit');

select tests.as_user('d1');
select throws_ok(format($$select public.review_fix_typos(%L, 'x')$$,
  (select id from public.review_items where item_id = '00000000-0000-0000-0000-00000000c002')),
  '42501', null, 'no council edit on your own dossier');

select tests.as_user('d2');
select throws_ok(format($$select public.review_fix_typos(%L, %L)$$,
  (select id from public.review_items where item_id = '00000000-0000-0000-0000-00000000c001'), 'Totally different text.'),
  '22023', null, 'a rewrite is refused');
select lives_ok(format($$select public.review_fix_typos(%L, %L)$$,
  (select id from public.review_items where item_id = '00000000-0000-0000-0000-00000000c001'),
  E'## Case\nHomework is this bad for sleep and health of every child in school.'), 'a typo fix is accepted');
reset role;
select is((select body_md from public.dossiers where id = '00000000-0000-0000-0000-00000000c001'),
  E'## Case\nHomework is this bad for sleep and health of every child in school.', 'the body is fixed');
select is((select kind from public.dossier_versions where dossier_id = '00000000-0000-0000-0000-00000000c001' order by version desc limit 1),
  'council_edit', 'the new version is marked as a council edit');
select is((select count(*)::int from public.dossier_versions where dossier_id = '00000000-0000-0000-0000-00000000c001' and kind = 'council_edit'), 1,
  'exactly one council-edit version');
select is((select body_md from public.dossier_versions where dossier_id = '00000000-0000-0000-0000-00000000c001' and kind = 'author' order by version desc limit 1),
  E'## Case\nHomework is tihs bad for sleep and health of every child in school.', 'the author text before the edit is kept');
select is((select count(*)::int from public.audit_log where action = 'review_fix_typos'), 1, 'the edit is audited');

-- the author can undo it; a stranger cannot
select tests.as_user('e2');
select throws_ok($$select public.dossier_undo_council_edit('00000000-0000-0000-0000-00000000c001')$$, '42501', null, 'a stranger cannot undo');
select tests.as_user('e1');
select lives_ok($$select public.dossier_undo_council_edit('00000000-0000-0000-0000-00000000c001')$$, 'the author undoes the council edit');
reset role;
select is((select body_md from public.dossiers where id = '00000000-0000-0000-0000-00000000c001'),
  E'## Case\nHomework is tihs bad for sleep and health of every child in school.', 'the author text is back');
select is((select kind from public.dossier_versions where dossier_id = '00000000-0000-0000-0000-00000000c001' order by version desc limit 1),
  'author', 'the undo version is the author''s');
select tests.as_user('e1');
select throws_ok($$select public.dossier_undo_council_edit('00000000-0000-0000-0000-00000000c001')$$, 'P0001', null, 'nothing left to undo');

-- an approval does not look like a council edit
select tests.as_user('d2');
select public.review_decide((select id from public.review_items where item_id = '00000000-0000-0000-0000-00000000c001'), 'approve', null);
reset role;
select is((select count(*)::int from public.dossier_versions where dossier_id = '00000000-0000-0000-0000-00000000c001' and kind = 'council_edit'), 1,
  'approving does not add a council-edit version');

-- 3. Escalate
select tests.as_user('d2');
select throws_ok(format($$select public.review_escalate(%L, '')$$,
  (select id from public.review_items where item_id = '00000000-0000-0000-0000-00000000c002')),
  '22023', null, 'a note is required to escalate');
select lives_ok(format($$select public.review_escalate(%L, 'I am not sure about the third claim.')$$,
  (select id from public.review_items where item_id = '00000000-0000-0000-0000-00000000c002')), 'escalate');
select throws_ok(format($$select public.review_decide(%L, 'approve', null)$$,
  (select id from public.review_items where item_id = '00000000-0000-0000-0000-00000000c002')),
  '42501', null, 'council cannot approve an escalated item');
select throws_ok(format($$select public.review_decide(%L, 'reject', 'No')$$,
  (select id from public.review_items where item_id = '00000000-0000-0000-0000-00000000c002')),
  '42501', null, 'council cannot reject an escalated item');
select throws_ok(format($$select public.review_fix_typos(%L, 'x')$$,
  (select id from public.review_items where item_id = '00000000-0000-0000-0000-00000000c002')),
  '42501', null, 'council cannot edit an escalated item');
select throws_ok(format($$select public.review_claim(%L)$$,
  (select id from public.review_items where item_id = '00000000-0000-0000-0000-00000000c002')),
  '42501', null, 'council cannot claim an escalated item');
select is((select escalated from public.review_queue(null, null) limit 1), true, 'the queue shows it as escalated');
reset role;
select is((select count(*)::int from public.staff_notices where kind = 'escalated_review'), 1, 'the operator gets an in-app notice');
select is((select body from public.staff_notices where kind = 'escalated_review'), 'A council member escalated an item for your decision.',
  'the notice carries no item text or name');

select tests.as_user('a1');
select lives_ok(format($$select public.review_decide(%L, 'approve', null)$$,
  (select id from public.review_items where item_id = '00000000-0000-0000-0000-00000000c002')), 'the operator can decide an escalated item');
select tests.as_user('d2');
select throws_ok(format($$select public.review_escalate(%L, 'again')$$,
  (select id from public.review_items where item_id = '00000000-0000-0000-0000-00000000c002')),
  'P0001', null, 'a decided item cannot be escalated');

select * from finish();
rollback;
