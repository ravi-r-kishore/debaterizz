-- T-027 pgTAP: Adult Mentor flow. Apply with a verified institutional email, council recommends,
-- operator approves. A mentor sees only assigned debates. Fake data only.
begin;
select no_plan();

create schema tests;
grant usage on schema tests to public;
create function tests.u(t text) returns uuid language sql immutable as
  $$ select ('00000000-0000-0000-0000-0000000000' || t)::uuid $$;
create function tests.as_user(t text, aal text default 'aal1') returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', tests.u(t), 'role', 'authenticated', 'aal', aal)::text, true);
  perform set_config('request.jwt.claim.sub', tests.u(t)::text, true);
  execute 'set local role authenticated';
end $$;
grant execute on all functions in schema tests to public;

delete from public.debates;
delete from public.dossiers;
delete from public.motions;
delete from public.consents;
delete from public.families;
delete from public.profiles;
delete from auth.users;

-- a1 operator, a2 deputy, d1 council, e1 student, b1 parent, f1 good applicant,
-- f2 unverified email, f3 free-mail address, f4 student who tries to apply
insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at) values
  (tests.u('a1'), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a1@example.invalid', now()),
  (tests.u('a2'), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a2@example.invalid', now()),
  (tests.u('d1'), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'd1@example.invalid', now()),
  (tests.u('e1'), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'e1@example.invalid', now()),
  (tests.u('b1'), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'b1@example.invalid', now()),
  (tests.u('f1'), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'teacher@school.example.invalid', now()),
  (tests.u('f2'), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'unverified@school.example.invalid', null),
  (tests.u('f3'), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'someone@gmail.com', now()),
  (tests.u('f4'), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'kid@school.example.invalid', now());
insert into public.profiles (id, role, status, display_name, grade) values
  (tests.u('a1'), 'operator', 'active', 'Operator', null),
  (tests.u('a2'), 'operator', 'active', 'Deputy', null),
  (tests.u('d1'), 'council', 'active', 'Council One', 11),
  (tests.u('e1'), 'student', 'active', 'Student', 9),
  (tests.u('b1'), 'parent', 'active', 'Parent', null),
  (tests.u('f4'), 'student', 'active', 'Kid Four', 8);
select is(public.bootstrap_admin(tests.u('a1'), 'operator'), 'ok', 'operator seat');
select is(public.bootstrap_admin(tests.u('a2'), 'deputy'), 'ok', 'deputy seat');

-- applying
select tests.as_user('f2');
select is(public.apply_mentor('Unverified', 'Fake School', 'v0'), 'email_not_verified', 'unverified email refused');
select tests.as_user('f3');
select is(public.apply_mentor('Free Mail', 'Fake School', 'v0'), 'institutional_email_required', 'free-mail address refused');
select tests.as_user('f4');
select throws_ok($$select public.apply_mentor('Kid', 'Fake School', 'v0')$$, '42501', null, 'an existing student account cannot apply');
select tests.as_user('b1');
select throws_ok($$select public.apply_mentor('Parent', 'Fake School', 'v0')$$, '42501', null, 'an existing parent account cannot apply');
select tests.as_user('f1');
select is(public.apply_mentor('Teacher One', 'Fake School', ''), 'conduct_required', 'Code of Conduct must be accepted');
select is(public.apply_mentor('', 'Fake School', 'v0'), 'name_required', 'name needed');
select is(public.apply_mentor('Teacher One', 'Fake School', 'v0'), 'ok', 'verified institutional email can apply');
select is(public.apply_mentor('Teacher One', 'Fake School', 'v0'), 'already_applied', 'second application refused');
reset role;
select is((select status::text || '/' || role::text from public.profiles where id = tests.u('f1')), 'pending/mentor', 'applicant is a pending mentor');

-- two debates; the mentor is rostered on d_in only (created now, so the pending mentor can be checked too)
insert into public.debates (id, starts_at) values
  ('00000000-0000-0000-0000-00000000d001', now() + interval '1 day'),
  ('00000000-0000-0000-0000-00000000d002', now() + interval '2 days');
insert into public.debate_roles (debate_id, user_id, role) values
  ('00000000-0000-0000-0000-00000000d001', tests.u('e1'), 'speaker'),
  ('00000000-0000-0000-0000-00000000d002', tests.u('e1'), 'speaker');

-- a pending mentor has no access to anything yet
select tests.as_user('f1');
select is((select count(*)::int from public.debates), 0, 'pending mentor sees no debates');
select throws_ok($$select * from public.pending_mentors()$$, '42501', null, 'mentor cannot open the application queue');

-- the queue: council or operator with the authenticator app
select tests.as_user('e1', 'aal2');
select throws_ok($$select * from public.pending_mentors()$$, '42501', null, 'student refused');
select tests.as_user('b1', 'aal2');
select throws_ok($$select * from public.pending_mentors()$$, '42501', null, 'parent refused');
select tests.as_user('d1', 'aal1');
select throws_ok($$select * from public.pending_mentors()$$, '42501', null, 'council without the authenticator app refused');
select tests.as_user('d1', 'aal2');
select is((select count(*)::int from public.pending_mentors()), 1, 'council sees the application');
select is((select email_domain from public.pending_mentors() limit 1), 'school.example.invalid', 'only the email domain is shown');
select is((select recommended from public.pending_mentors() limit 1), false, 'not yet recommended');

-- approving needs a recommendation first, and only an operator seat holder can approve
select tests.as_user('a1', 'aal2');
select throws_ok($$select public.decide_mentor(tests.u('f1'), 'approve', null)$$, '22023', null, 'cannot approve before the council recommends');
select tests.as_user('d1', 'aal2');
select throws_ok($$select public.decide_mentor(tests.u('f1'), 'approve', null)$$, '42501', null, 'council cannot approve');
select throws_ok($$select public.recommend_mentor(tests.u('e1'), 'x')$$, '22023', null, 'cannot recommend a non-applicant');
select tests.as_user('e1', 'aal2');
select throws_ok($$select public.recommend_mentor(tests.u('f1'), 'x')$$, '42501', null, 'student cannot recommend');
select tests.as_user('d1', 'aal1');
select throws_ok($$select public.recommend_mentor(tests.u('f1'), 'x')$$, '42501', null, 'recommend needs the authenticator app');
select tests.as_user('d1', 'aal2');
select is(public.recommend_mentor(tests.u('f1'), 'Known to the school.'), 'ok', 'council recommends');
select is((select recommended from public.pending_mentors() limit 1), true, 'queue shows the recommendation');
select tests.as_user('a1', 'aal1');
select throws_ok($$select public.decide_mentor(tests.u('f1'), 'approve', null)$$, '42501', null, 'approve needs the authenticator app');
select tests.as_user('a1', 'aal2');
select throws_ok($$select public.decide_mentor(tests.u('f1'), 'decline', null)$$, '22023', null, 'decline needs a reason');
select throws_ok($$select public.decide_mentor(tests.u('f1'), 'sure', null)$$, '22023', null, 'unknown decision refused');
select is(public.decide_mentor(tests.u('f1'), 'approve', null), 'ok', 'operator approves');
reset role;
select is((select status::text from public.profiles where id = tests.u('f1')), 'active', 'approved mentor is active');
select is((select count(*)::int from public.audit_log where action in ('mentor_recommend', 'mentor_approve')), 2, 'recommendation and approval audited');

-- access limits: only assigned debates
insert into public.debate_roles (debate_id, user_id, role) values
  ('00000000-0000-0000-0000-00000000d001', tests.u('f1'), 'judge');
select tests.as_user('f1');
select is((select count(*)::int from public.debates), 1, 'mentor sees only the assigned debate');
select is((select id from public.debates), '00000000-0000-0000-0000-00000000d001'::uuid, 'and it is the right one');
select is((select count(*)::int from public.debate_roles where debate_id = '00000000-0000-0000-0000-00000000d002'), 0, 'no roster of an unassigned debate');
select is((select count(*)::int from public.families), 0, 'mentor sees no families');
select is((select count(*)::int from public.consents), 0, 'mentor sees no consents');
select throws_ok($$insert into public.signups (debate_id, user_id) values ('00000000-0000-0000-0000-00000000d001', tests.u('f1'))$$, '42501', null, 'mentor cannot sign up as a speaker');
select throws_ok($$select public.pending_families()$$, '42501', null, 'mentor cannot open the family queue');
select throws_ok($$select public.add_admin_seat(tests.u('f1'), 'deputy')$$, '42501', null, 'mentor cannot add admin seats');

-- a declined applicant is not active
reset role;
insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at)
  values (tests.u('f5'), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'other@school.example.invalid', now());
select tests.as_user('f5');
select is(public.apply_mentor('Teacher Two', 'Fake School', 'v0'), 'ok', 'second applicant applies');
select tests.as_user('d1', 'aal2');
select is(public.recommend_mentor(tests.u('f5'), null), 'ok', 'recommended');
select tests.as_user('a1', 'aal2');
select is(public.decide_mentor(tests.u('f5'), 'decline', 'Could not verify.'), 'ok', 'operator declines');
reset role;
select is((select status::text from public.profiles where id = tests.u('f5')), 'suspended', 'declined applicant is not active');

select * from finish();
rollback;
