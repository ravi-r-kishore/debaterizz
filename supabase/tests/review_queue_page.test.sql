-- T-046 pgTAP: council queue page. List oldest first, search, claim (30 minutes), preview,
-- the claim blocks other deciders, approve with a 2-minute undo. Fake data only.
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
from unnest(array['d1','d2','e1','e2']) as x;
insert into public.profiles (id, role, status, display_name, grade) values
  (tests.u('d1'), 'council', 'active', 'Council One', 11),
  (tests.u('d2'), 'council', 'active', 'Council Two', 12),
  (tests.u('e1'), 'student', 'active', 'Student One', 9),
  (tests.u('e2'), 'student', 'active', 'Student Two', 9);

-- three motions from e1 (one is d1's own), one resource, one blog post
insert into public.motions (id, text, status, submitted_by) values
  ('00000000-0000-0000-0000-00000000a001', 'This house would ban homework', 'draft', tests.u('e1')),
  ('00000000-0000-0000-0000-00000000a002', 'This house would ban 100% of exams', 'draft', tests.u('e1')),
  ('00000000-0000-0000-0000-00000000a003', 'This house would pay students to study', 'draft', tests.u('d1'));
insert into public.blog_posts (id, title, body_md, author_id, status) values
  ('00000000-0000-0000-0000-00000000b001', 'My first debate', 'Hello **world**', tests.u('e2'), 'draft');

select tests.as_user('e1');
select public.submit_for_review('motion', '00000000-0000-0000-0000-00000000a001');
select public.submit_for_review('motion', '00000000-0000-0000-0000-00000000a002');
select tests.as_user('d1');
select public.submit_for_review('motion', '00000000-0000-0000-0000-00000000a003');
select tests.as_user('e2');
select public.submit_for_review('blog_post', '00000000-0000-0000-0000-00000000b001');
reset role;
-- fix the ages: a001 oldest, then a002, a003, b001 newest
update public.review_items set submitted_at = now() - interval '72 hours' where item_id = '00000000-0000-0000-0000-00000000a001';
update public.review_items set submitted_at = now() - interval '30 hours' where item_id = '00000000-0000-0000-0000-00000000a002';
update public.review_items set submitted_at = now() - interval '2 hours' where item_id = '00000000-0000-0000-0000-00000000a003';

-- students cannot use the queue functions
select tests.as_user('e2');
select throws_ok($$select * from public.review_queue(null, null)$$, '42501', null, 'a student cannot list the queue');
select throws_ok(format($$select public.review_claim(%L)$$, (select id from public.review_items limit 1)), '42501', null, 'a student cannot claim');
select throws_ok(format($$select * from public.review_preview(%L)$$, (select id from public.review_items limit 1)), '42501', null, 'a student cannot preview');

-- the list: oldest first, with titles
select tests.as_user('d2');
select is((select array_agg(title order by submitted_at) from public.review_queue(null, null)),
  array['This house would ban homework', 'This house would ban 100% of exams', 'This house would pay students to study', 'My first debate'],
  'the queue is oldest first');
select is((select count(*)::int from public.review_queue('blog_post', null)), 1, 'type filter works');
select is((select count(*)::int from public.review_queue(null, 'ban')), 2, 'title search works');
select is((select count(*)::int from public.review_queue(null, '100%')), 1, 'search treats % as plain text');
select is((select count(*)::int from public.review_queue(null, '%')), 1, 'a lone % does not match everything');
select throws_ok($$select * from public.review_queue('banana', null)$$, '22023', null, 'unknown type refused');
select is((select is_own from public.review_queue(null, 'pay students')), false, 'not own for another reviewer');
select tests.as_user('d1');
select is((select is_own from public.review_queue(null, 'pay students')), true, 'own item is flagged for its author');

-- preview
select tests.as_user('d2');
select is((select body from public.review_preview((select id from public.review_items where item_id = '00000000-0000-0000-0000-00000000b001'))),
  'Hello **world**', 'the blog preview returns the body');
select is((select title from public.review_preview((select id from public.review_items where item_id = '00000000-0000-0000-0000-00000000a001'))),
  'This house would ban homework', 'the motion preview returns the text');

-- claim
select lives_ok(format($$select public.review_claim(%L)$$, (select id from public.review_items where item_id = '00000000-0000-0000-0000-00000000a001')), 'd2 claims');
select tests.as_user('d1');
select is((select claimed_by_other from public.review_queue(null, 'homework')), true, 'd1 sees it is claimed by someone else');
select throws_ok(format($$select public.review_claim(%L)$$, (select id from public.review_items where item_id = '00000000-0000-0000-0000-00000000a001')),
  'P0001', null, 'a second claim is refused');
select throws_ok(format($$select public.review_decide(%L, 'approve', null)$$, (select id from public.review_items where item_id = '00000000-0000-0000-0000-00000000a001')),
  'P0001', null, 'another member cannot decide a claimed item');
select throws_ok(format($$select public.review_claim(%L)$$, (select id from public.review_items where item_id = '00000000-0000-0000-0000-00000000a003')),
  '42501', null, 'cannot claim your own item');
-- the claim lapses after 30 minutes
reset role;
update public.review_items set claimed_until = now() - interval '1 minute' where item_id = '00000000-0000-0000-0000-00000000a001';
select tests.as_user('d1');
select lives_ok(format($$select public.review_claim(%L)$$, (select id from public.review_items where item_id = '00000000-0000-0000-0000-00000000a001')), 'an expired claim can be taken');
select lives_ok(format($$select public.review_release(%L)$$, (select id from public.review_items where item_id = '00000000-0000-0000-0000-00000000a001')), 'release works');
select is((select claimed_by_other from public.review_queue(null, 'homework')), false, 'released item is free');

-- approve and undo
select lives_ok(format($$select public.review_decide(%L, 'approve', null)$$, (select id from public.review_items where item_id = '00000000-0000-0000-0000-00000000a001')), 'approve');
reset role;
select is((select status::text from public.motions where id = '00000000-0000-0000-0000-00000000a001'), 'approved', 'motion approved');
select tests.as_user('d2');
select throws_ok(format($$select public.review_undo(%L)$$, (select id from public.review_items where item_id = '00000000-0000-0000-0000-00000000a001')),
  '42501', null, 'only the approver can undo');
select tests.as_user('d1');
select lives_ok(format($$select public.review_undo(%L)$$, (select id from public.review_items where item_id = '00000000-0000-0000-0000-00000000a001')), 'the approver undoes within 2 minutes');
reset role;
select is((select status::text from public.motions where id = '00000000-0000-0000-0000-00000000a001'), 'submitted', 'motion is back in review');
select is((select state from public.review_items where item_id = '00000000-0000-0000-0000-00000000a001'), 'pending_review', 'item is pending again');
select is((select count(*)::int from public.audit_log where action = 'review_undo'), 1, 'undo is audited');

select tests.as_user('d1');
select public.review_decide((select id from public.review_items where item_id = '00000000-0000-0000-0000-00000000a001'), 'approve', null);
reset role;
update public.review_items set decided_at = now() - interval '3 minutes' where item_id = '00000000-0000-0000-0000-00000000a001';
select tests.as_user('d1');
select throws_ok(format($$select public.review_undo(%L)$$, (select id from public.review_items where item_id = '00000000-0000-0000-0000-00000000a001')),
  'P0001', null, 'undo is refused after 2 minutes');

select * from finish();
rollback;
