-- T-042 pgTAP: dossier builder core. Drafts are private, Faculty Verified is settable only by a
-- mentor or council (never the author), body limits and https-only links, 10-draft cap.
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
delete from public.dossiers;
delete from public.motions;
delete from public.consents;
delete from public.families;
delete from public.profiles;
delete from auth.users;

-- d1 council, e1 and e2 students, c1 mentor
insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at)
select tests.u(x), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', x || '@example.invalid', now()
from unnest(array['d1','e1','e2','c1']) as x;
insert into public.profiles (id, role, status, display_name, grade) values
  (tests.u('d1'), 'council', 'active', 'Council One', 11),
  (tests.u('e1'), 'student', 'active', 'Student One', 9),
  (tests.u('e2'), 'student', 'active', 'Student Two', 9),
  (tests.u('c1'), 'mentor', 'active', 'Mentor', null);
insert into public.motions (id, text, status, submitted_by) values
  ('00000000-0000-0000-0000-00000000b001', 'This house would fake dossiers', 'approved', tests.u('d1'));
insert into public.dossiers (id, motion_id, body_md, status, author_id) values
  ('00000000-0000-0000-0000-00000000c001', '00000000-0000-0000-0000-00000000b001', 'Draft by e1', 'draft', tests.u('e1')),
  ('00000000-0000-0000-0000-00000000c002', '00000000-0000-0000-0000-00000000b001', 'Approved by e1', 'approved', tests.u('e1')),
  ('00000000-0000-0000-0000-00000000c003', '00000000-0000-0000-0000-00000000b001', 'Approved by c1', 'approved', tests.u('c1'));

-- Drafts are private to the author.
select tests.as_user('e2');
select is((select count(*)::int from public.dossiers where status = 'draft'), 0, 'another student cannot see a draft');
select is((select count(*)::int from public.dossiers), 2, 'but sees approved dossiers');
select tests.as_user('e1');
select is((select count(*)::int from public.dossiers where status = 'draft'), 1, 'the author sees the draft');

-- Faculty Verified: nobody sets the column directly, and only mentor or council can use the function.
select throws_ok($$update public.dossiers set faculty_verified_by = tests.u('e1') where id = '00000000-0000-0000-0000-00000000c002'$$,
  '42501', null, 'author cannot write faculty_verified_by directly');
select throws_ok($$select public.set_faculty_verified('00000000-0000-0000-0000-00000000c002', true)$$,
  '42501', null, 'student cannot set the badge, even on their own dossier');
select tests.as_user('e2');
select throws_ok($$select public.set_faculty_verified('00000000-0000-0000-0000-00000000c002', true)$$,
  '42501', null, 'another student cannot set the badge');
select tests.as_user('c1');
select throws_ok($$select public.set_faculty_verified('00000000-0000-0000-0000-00000000c003', true)$$,
  '42501', null, 'a mentor cannot verify their own dossier');
select throws_ok($$select public.set_faculty_verified('00000000-0000-0000-0000-00000000c001', true)$$,
  'P0001', null, 'only approved dossiers can be verified');
select lives_ok($$select public.set_faculty_verified('00000000-0000-0000-0000-00000000c002', true)$$,
  'a mentor can verify someone else''s approved dossier');
select tests.as_user('e2');
select is((select faculty_verified_by from public.dossiers where id = '00000000-0000-0000-0000-00000000c002'),
  tests.u('c1'), 'the badge records who set it');
select tests.as_user('d1');
select lives_ok($$select public.set_faculty_verified('00000000-0000-0000-0000-00000000c002', false)$$,
  'council can remove the badge');
reset role;
select is((select count(*)::int from public.audit_log where action = 'dossier.faculty_verified'), 2, 'both changes are audited');

-- Body rules: size, https-only links, at most 20 links.
select tests.as_user('e1');
select throws_ok($$update public.dossiers set body_md = 'See [x](javascript:alert(1))' where id = '00000000-0000-0000-0000-00000000c001'$$,
  '23514', null, 'a javascript: link is refused');
select throws_ok($$update public.dossiers set body_md = 'See [x](http://example.invalid)' where id = '00000000-0000-0000-0000-00000000c001'$$,
  '23514', null, 'a plain http link is refused');
select lives_ok($$update public.dossiers set body_md = 'See [x](https://example.invalid/a)' where id = '00000000-0000-0000-0000-00000000c001'$$,
  'an https link is fine');
select throws_ok($$update public.dossiers set body_md = repeat('[x](https://example.invalid) ', 21) where id = '00000000-0000-0000-0000-00000000c001'$$,
  '23514', null, '21 links are refused');
select throws_ok($$update public.dossiers set body_md = repeat('a', 40001) where id = '00000000-0000-0000-0000-00000000c001'$$,
  '23514', null, 'a body over the size limit is refused');

-- Ten drafts at most.
select lives_ok($$insert into public.dossiers (motion_id, status, author_id)
  select '00000000-0000-0000-0000-00000000b001', 'draft', tests.u('e1') from generate_series(1, 9)$$, 'up to 10 drafts');
select throws_ok($$insert into public.dossiers (motion_id, status, author_id)
  values ('00000000-0000-0000-0000-00000000b001', 'draft', tests.u('e1'))$$,
  'P0001', null, 'an 11th draft is refused');
select tests.as_user('e2');
select lives_ok($$insert into public.dossiers (motion_id, status, author_id)
  values ('00000000-0000-0000-0000-00000000b001', 'draft', tests.u('e2'))$$, 'the cap is per author');

select * from finish();
rollback;
