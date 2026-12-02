-- T-040 pgTAP: review-queue engine. Submit, decide, reason text, audit, and the rule that
-- nobody approves their own item, for every content type. Fake data only.
begin;
select no_plan();

create schema tests;
grant usage on schema tests to public;
create function tests.u(t text) returns uuid language sql immutable as
  $$ select ('00000000-0000-0000-0000-0000000000' || t)::uuid $$;
create function tests.as_user(t text, aal text default 'aal2') returns void language plpgsql as $$
begin
  execute 'reset role';
  -- council members act only with the authenticator app and the first-login steps done (T-046a)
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

-- a1 operator, d1 and d2 council, e1 and e2 students, b1 parent of e1 and d1, m1 mentor
insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at)
select tests.u(x), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', x || '@example.invalid', now()
from unnest(array['a1','d1','d2','e1','e2','b1','c1']) as x;
insert into public.profiles (id, role, status, display_name, grade, photo_url) values
  (tests.u('a1'), 'operator', 'active', 'Operator', null, null),
  (tests.u('d1'), 'council', 'active', 'Council One', 11, 'fake/d1.png'),
  (tests.u('d2'), 'council', 'active', 'Council Two', 12, null),
  (tests.u('e1'), 'student', 'active', 'Student One', 9, 'fake/e1.png'),
  (tests.u('e2'), 'student', 'active', 'Student Two', 9, null),
  (tests.u('b1'), 'parent', 'active', 'Parent', null, null),
  (tests.u('c1'), 'mentor', 'active', 'Mentor', null, null);
insert into public.families (parent_id, child_id, consent_version, consent_scope, consented_at) values
  (tests.u('b1'), tests.u('e1'), 'v0', '{"photo": true, "chat": false, "leaderboard": false}', now()),
  (tests.u('b1'), tests.u('d1'), 'v0', '{"photo": true, "chat": false, "leaderboard": false}', now());

-- Fixture helper: create one unsubmitted item of a type for an author; returns the item id.
create function tests.mk(t text, author uuid) returns uuid language plpgsql as $$
declare i uuid := gen_random_uuid();
begin
  if t = 'motion' then
    insert into public.motions (id, text, status, submitted_by) values (i, 'This house tests fake motions', 'draft', author);
  elsif t = 'dossier' then
    insert into public.motions (id, text, status) values (i, 'This house hosts fake dossiers', 'approved');
    insert into public.dossiers (id, motion_id, status, author_id) values (i, i, 'draft', author);
  elsif t = 'resource' then
    insert into public.resources (id, title, format, status, submitted_by) values (i, 'Fake guide', 'guide', 'draft', author);
  elsif t = 'blog_post' then
    insert into public.blog_posts (id, title, status, author_id) values (i, 'Fake post', 'draft', author);
  elsif t = 'photo' then
    i := author;
  elsif t = 'recap' then
    insert into public.debates (id, starts_at, chair_id) values (i, now(), author);
    insert into public.results (debate_id, recap_md) values (i, 'Fake recap');
  end if;
  return i;
end $$;
grant execute on function tests.mk(text, uuid) to public;

create function tests.st(t text, i uuid) returns text language sql as $$
  select case t
    when 'motion' then (select status::text from public.motions where id = i)
    when 'dossier' then (select status::text from public.dossiers where id = i)
    when 'resource' then (select status::text from public.resources where id = i)
    when 'blog_post' then (select status::text from public.blog_posts where id = i)
    when 'photo' then (select photo_approved::text from public.profiles where id = i)
    when 'recap' then (select (published_at is not null)::text from public.results where debate_id = i)
  end $$;
grant execute on function tests.st(text, uuid) to public;

create temp table ids (t text, who text, id uuid, qid uuid);
grant all on ids to public;

-- Every content type: an author who is council or operator cannot approve their own item.
do $$
declare t text; w text; i uuid;
begin
  foreach t in array array['motion','dossier','resource','blog_post','photo','recap'] loop
    foreach w in array array['d1','a1'] loop
      if t = 'photo' and w = 'a1' then continue; end if;
      insert into ids (t, who, id) values (t, w, tests.mk(t, tests.u(w)));
    end loop;
  end loop;
end $$;

-- submit
select tests.as_user('e2');
select throws_ok(format($$select public.submit_for_review('motion', %L)$$, (select id from ids where t = 'motion' and who = 'd1')),
  '42501', null, 'e2 cannot submit someone else''s motion');
select throws_ok($$select public.submit_for_review('banana', gen_random_uuid())$$, '22023', null, 'unknown content type refused');

do $$
declare r record; q uuid;
begin
  for r in select * from ids loop
    perform tests.as_user(r.who);
    q := public.submit_for_review(r.t, r.id);
    update ids set qid = q where ids.t = r.t and ids.who = r.who;
  end loop;
  perform tests.as_user('d1');
end $$;
reset role;
select is((select count(*)::int from public.review_items where state = 'pending_review'), 11, 'eleven items are waiting');
select is(tests.st('motion', (select id from ids where t = 'motion' and who = 'd1')), 'submitted', 'a submitted motion shows as submitted');

-- the self-approval rule, for every content type and both approve and reject routes
do $$
declare r record; d text; ok boolean;
begin
  for r in select * from ids loop
    foreach d in array array['approve','request_changes','reject'] loop
      perform tests.as_user(r.who);
      ok := false;
      begin
        perform public.review_decide(r.qid, d, 'Fake reason text');
      exception when sqlstate '42501' then ok := true;
      end;
      if not ok then raise exception 'self-decision "%" allowed for % by %', d, r.t, r.who; end if;
    end loop;
  end loop;
end $$;
reset role;
select is((select count(*)::int from public.review_items where state = 'pending_review'), 11, 'no self-decision changed anything');
select is((select count(*)::int from ids where tests.st(t, id) in ('true', 'approved')), 0, 'no item became approved or published');

-- direct table tricks do not work either
select tests.as_user('d1');
select throws_ok(format($$update public.review_items set state = 'approved' where id = %L$$, (select qid from ids where t = 'motion' and who = 'd1')),
  '42501', null, 'review_items cannot be updated directly');
select throws_ok($$insert into public.review_items (item_type, item_id, author_id, state) values ('motion', gen_random_uuid(), tests.u('d1'), 'approved')$$,
  '42501', null, 'review_items cannot be inserted directly');

-- who can decide
select tests.as_user('e2');
select throws_ok(format($$select public.review_decide(%L, 'approve', 'ok')$$, (select qid from ids where t = 'motion' and who = 'd1')),
  '42501', null, 'a student cannot decide');
select tests.as_user('c1');
select throws_ok(format($$select public.review_decide(%L, 'approve', 'ok')$$, (select qid from ids where t = 'motion' and who = 'd1')),
  '42501', null, 'a mentor cannot decide');

-- a second council member decides each type
select tests.as_user('d2');
select throws_ok(format($$select public.review_decide(%L, 'maybe', 'ok')$$, (select qid from ids where t = 'motion' and who = 'd1')),
  '22023', null, 'unknown decision refused');
select throws_ok(format($$select public.review_decide(%L, 'reject', '')$$, (select qid from ids where t = 'motion' and who = 'd1')),
  '22023', null, 'a reject needs a reason');
select throws_ok(format($$select public.review_decide(%L, 'request_changes', '  ')$$, (select qid from ids where t = 'motion' and who = 'd1')),
  '22023', null, 'a change request needs a reason');
select throws_ok(format($$select public.review_decide(%L, 'approve', %L)$$, (select qid from ids where t = 'motion' and who = 'd1'), repeat('x', 501)),
  '22023', null, 'a reason over 500 characters is refused');

do $$
declare r record;
begin
  for r in select * from ids loop
    perform public.review_decide(r.qid, 'approve', null);
  end loop;
end $$;
reset role;
select is((select count(*)::int from public.review_items where state = 'approved' and reviewer_id = tests.u('d2')), 11, 'd2 approved all eleven');
select is((select count(*)::int from ids where tests.st(t, id) in ('true', 'approved')), 11, 'every content type became approved or published');
select is((select count(*)::int from public.audit_log where action = 'review_approve' and actor = tests.u('d2')), 11, 'each decision is in the audit log');
select is((select count(*)::int from public.audit_log where action = 'review_approve' and target not like '%:%'), 0, 'audit targets are type:id only');

select tests.as_user('d2');
select throws_ok(format($$select public.review_decide(%L, 'reject', 'Too late')$$, (select qid from ids where t = 'motion' and who = 'd1')),
  'P0001', null, 'an item that is already decided cannot be decided again');

-- request changes, then resubmit, then reject; reasons are visible to the author only
reset role;
insert into ids (t, who, id) values ('motion', 'e1', tests.mk('motion', tests.u('e1')));
select tests.as_user('e1');
select lives_ok(format($$update ids set qid = public.submit_for_review('motion', %L) where t = 'motion' and who = 'e1'$$, (select id from ids where t = 'motion' and who = 'e1')),
  'a student can submit their own motion');
select throws_ok(format($$select public.submit_for_review('motion', %L)$$, (select id from ids where t = 'motion' and who = 'e1')),
  'P0001', null, 'cannot submit twice while one is waiting');
select tests.as_user('d1');
select lives_ok(format($$select public.review_decide(%L, 'request_changes', 'Please add a clearer wording')$$, (select qid from ids where t = 'motion' and who = 'e1')),
  'a council member asks for changes');
reset role;
select is(tests.st('motion', (select id from ids where t = 'motion' and who = 'e1')), 'draft', 'changes requested sends it back to draft so the author can edit');
select is((select state || '/' || reason from public.review_items where id = (select qid from ids where t = 'motion' and who = 'e1')),
  'changes_requested/Please add a clearer wording', 'state and reason are stored');

select tests.as_user('e1');
select is((select count(*)::int from public.review_items), 1, 'e1 sees only their own review items');
select is((select reason from public.review_items limit 1), 'Please add a clearer wording', 'the author sees the reason');
select tests.as_user('e2');
select is((select count(*)::int from public.review_items), 0, 'e2 sees none of them');
select tests.as_user('d1');
select cmp_ok((select count(*)::int from public.review_items), '>', 1, 'council sees the queue');

select tests.as_user('e1');
select lives_ok(format($$update ids set qid = public.submit_for_review('motion', %L) where t = 'motion' and who = 'e1'$$, (select id from ids where t = 'motion' and who = 'e1')),
  'after changes, the author sends it again');
select tests.as_user('d2');
select lives_ok(format($$select public.review_decide(%L, 'reject', 'Not a debatable motion')$$, (select qid from ids where t = 'motion' and who = 'e1')),
  'a council member rejects it');
reset role;
select is(tests.st('motion', (select id from ids where t = 'motion' and who = 'e1')), 'rejected', 'the motion is rejected');
select is((select count(*)::int from public.review_items where item_id = (select id from ids where t = 'motion' and who = 'e1')), 2, 'both rounds are kept as history');

-- photo needs the parent's consent
update public.families set consent_scope = '{"photo": false, "chat": false, "leaderboard": false}' where child_id = tests.u('e1');
select tests.as_user('e1');
select throws_ok($$select public.submit_for_review('photo', tests.u('e1'))$$, '42501', null, 'a photo cannot be submitted without the parent''s photo consent');
select tests.as_user('e2');
select throws_ok($$select public.submit_for_review('photo', tests.u('e2'))$$, 'P0001', null, 'a photo cannot be submitted when none is uploaded');
select throws_ok($$select public.submit_for_review('photo', tests.u('e1'))$$, '42501', null, 'nobody submits another person''s photo');
select * from finish();
rollback;
