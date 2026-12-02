-- T-042d pgTAP: submit, queue position, and editing after approval.
-- The old approved dossier stays live until the replacement is approved; changes requested
-- leaves it untouched.
begin;
select no_plan();

create schema tests;
grant usage on schema tests to public;
create function tests.u(t text) returns uuid language sql immutable as
  $$ select ('00000000-0000-0000-0000-0000000000' || t)::uuid $$;
create function tests.as_user(t text) returns void language plpgsql as $$
begin
  execute 'reset role';
  -- council members act only with the authenticator app and the first-login steps done (T-046a)
  insert into public.council_onboarding select id, now(), now(), now(), now() from public.profiles
    where id = tests.u(t) and role = 'council' on conflict do nothing;
  perform set_config('request.jwt.claims', json_build_object('sub', tests.u(t), 'role', 'authenticated', 'aal', 'aal2')::text, true);
  perform set_config('request.jwt.claim.sub', tests.u(t)::text, true);
  execute 'set local role authenticated';
end $$;
-- Look a dossier up by its text (students cannot choose their own ids).
create function tests.d(b text) returns uuid language sql security definer as
  $$ select id from public.dossiers where body_md = b $$;
create function tests.r(b text, open_only boolean default true) returns uuid language sql security definer as
  $$ select ri.id from public.review_items ri join public.dossiers d on d.id = ri.item_id
     where d.body_md = b and (not open_only or ri.state = 'pending_review') $$;
grant execute on all functions in schema tests to public;

delete from public.review_items;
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
from unnest(array['d1','e1','e2','e3']) as x;
insert into public.profiles (id, role, status, display_name, grade) values
  (tests.u('d1'), 'council', 'active', 'Council One', 11),
  (tests.u('e1'), 'student', 'active', 'Student One', 9),
  (tests.u('e2'), 'student', 'active', 'Student Two', 9),
  (tests.u('e3'), 'student', 'active', 'Student Three', 9);
insert into public.motions (id, text, status, submitted_by) values
  ('00000000-0000-0000-0000-00000000b001', 'This house would submit dossiers', 'approved', tests.u('d1'));

-- Two students submit; the queue position counts only items sent earlier.
select tests.as_user('e1');
insert into public.dossiers (motion_id, body_md, status, author_id)
  values ('00000000-0000-0000-0000-00000000b001', 'first', 'draft', tests.u('e1'));
select lives_ok($$select public.submit_for_review('dossier', tests.d('first'))$$, 'a student submits a draft');
select tests.as_user('e2');
insert into public.dossiers (motion_id, body_md, status, author_id)
  values ('00000000-0000-0000-0000-00000000b001', 'second', 'draft', tests.u('e2'));
select public.submit_for_review('dossier', tests.d('second'));
reset role;
update public.review_items set submitted_at = now() - interval '1 hour' where item_id = tests.d('first');
select tests.as_user('e2');
select is(public.review_queue_position(tests.r('second')), 2, 'the second submission is in place 2');
select tests.as_user('e1');
select is(public.review_queue_position(tests.r('first')), 1, 'the first is in place 1');
select throws_ok($$select public.review_queue_position(tests.r('second'))$$,
  '42501', null, 'you cannot ask the position of someone else''s item');

-- Approve the first one.
select tests.as_user('d1');
select public.review_decide(tests.r('first'), 'approve', null);

-- Editing after approval: a new draft that replaces the approved one.
select tests.as_user('e3');
select throws_ok($$insert into public.dossiers (motion_id, body_md, status, author_id, replaces_id)
  values ('00000000-0000-0000-0000-00000000b001', 'x', 'draft', tests.u('e3'), tests.d('first'))$$,
  '42501', null, 'you cannot replace someone else''s dossier');
select tests.as_user('e2');
select throws_ok($$insert into public.dossiers (motion_id, body_md, status, author_id, replaces_id)
  values ('00000000-0000-0000-0000-00000000b001', 'x', 'draft', tests.u('e2'), tests.d('first'))$$,
  '42501', null, 'the dossier being replaced must be your own');
select tests.as_user('e1');
select lives_ok($$insert into public.dossiers (motion_id, body_md, status, author_id, replaces_id)
  values ('00000000-0000-0000-0000-00000000b001', 'first, improved', 'draft', tests.u('e1'), tests.d('first'))$$,
  'the author starts a new version of an approved dossier');
select is((select status::text from public.dossiers where body_md = 'first'), 'approved', 'the old version stays approved while the new one is a draft');
select public.submit_for_review('dossier', tests.d('first, improved'));
select is((select status::text from public.dossiers where body_md = 'first'), 'approved', 'and while it is in review');

-- Changes requested: the old one is still live.
select tests.as_user('d1');
select public.review_decide(tests.r('first, improved'), 'request_changes', 'Add a source');
select is((select status::text from public.dossiers where body_md = 'first'), 'approved', 'changes requested leaves the old version live');

-- Resubmit and approve: the new one goes live and the old one steps aside.
select tests.as_user('e1');
select public.submit_for_review('dossier', tests.d('first, improved'));
select tests.as_user('d1');
select public.review_decide(tests.r('first, improved'), 'approve', null);
select is((select status::text from public.dossiers where body_md = 'first, improved'), 'approved', 'the new version is approved');
select is((select status::text from public.dossiers where body_md = 'first'), 'hidden', 'the old version steps aside only now');

select * from finish();
rollback;
