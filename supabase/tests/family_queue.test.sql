-- T-026 pgTAP: operator "pending families" queue. Operator only, and only with an authenticator
-- app sign-in (aal2). Council, parents, students, mentors and anon are refused.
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
create function tests.as_anon() returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
  execute 'set local role anon';
end $$;
grant execute on all functions in schema tests to public;

delete from public.debates;
delete from public.dossiers;
delete from public.motions;
delete from public.consents;
delete from public.families;
delete from public.profiles;
delete from auth.users;

insert into auth.users (id, instance_id, aud, role)
select tests.u(x), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated'
from unnest(array['a1','a2','d1','b1','b2','c1','c2','e1','e2']) as x;
insert into public.profiles (id, role, status, display_name, grade, school_text) values
  (tests.u('a1'), 'operator', 'active', 'Operator', null, null),
  (tests.u('a2'), 'operator', 'active', 'Deputy', null, null),
  (tests.u('d1'), 'council', 'active', 'Council One', 11, null),
  (tests.u('b1'), 'parent', 'pending', 'Parent One', null, null),
  (tests.u('b2'), 'parent', 'pending', 'Parent Two', null, null),
  (tests.u('c1'), 'student', 'active', 'Kid One', 7, 'Fake School'),
  (tests.u('c2'), 'student', 'pending', 'Kid Two', 10, 'Fake School'),
  (tests.u('e1'), 'student', 'active', 'Student', 9, null),
  (tests.u('e2'), 'mentor', 'active', 'Mentor', null, null);
insert into public.families (parent_id, child_id) values
  (tests.u('b1'), tests.u('c1')), (tests.u('b2'), tests.u('c2'));
insert into public.parent_declarations (parent_id, declaration_version, declared_at) values
  (tests.u('b1'), 'v0', now() - interval '2 days'), (tests.u('b2'), 'v0', now() - interval '1 day');

-- both admin seats exist (T-026a: no approvals without a Deputy)
select is(public.bootstrap_admin(tests.u('a1'), 'operator'), 'ok', 'operator seat created');
select is(public.bootstrap_admin(tests.u('a2'), 'deputy'), 'ok', 'deputy seat created');

-- who may open the queue
select tests.as_anon();
select throws_ok($$select * from public.pending_families()$$, '42501', null, 'anon refused');
select tests.as_user('b1', 'aal2');
select throws_ok($$select * from public.pending_families()$$, '42501', null, 'parent refused');
select tests.as_user('e1', 'aal2');
select throws_ok($$select * from public.pending_families()$$, '42501', null, 'student refused');
select tests.as_user('e2', 'aal2');
select throws_ok($$select * from public.pending_families()$$, '42501', null, 'mentor refused');
select tests.as_user('d1', 'aal2');
select throws_ok($$select * from public.pending_families()$$, '42501', null, 'council refused even with an authenticator app');
select tests.as_user('a1', 'aal1');
select throws_ok($$select * from public.pending_families()$$, '42501', null, 'operator without the authenticator app refused');
select throws_ok($$select public.decide_family(tests.u('b1'), 'approve', null)$$, '42501', null, 'operator without the authenticator app cannot decide');
select ok(not public.is_admin_mfa(), 'is_admin_mfa is false without aal2');

-- the queue itself
select tests.as_user('a1', 'aal2');
select ok(public.is_admin_mfa(), 'is_admin_mfa is true for operator with aal2');
select is((select count(*)::int from public.pending_families()), 2, 'two pending families');
select is((select parent_id from public.pending_families() limit 1), tests.u('b1'), 'oldest declaration first');
select is((select child_display_name from public.pending_families() where parent_id = tests.u('b2')), 'Kid Two', 'child display name shown');
select is((select child_grade::int from public.pending_families() where parent_id = tests.u('b2')), 10, 'child grade shown');
select is((select school_text from public.pending_families() where parent_id = tests.u('b1')), 'Fake School', 'school text shown');
select ok((select declared_at is not null from public.pending_families() where parent_id = tests.u('b1')), 'declaration time shown');

-- decisions
select throws_ok($$select public.decide_family(tests.u('b1'), 'delete_everything', null)$$, '22023', null, 'unknown decision refused');
select throws_ok($$select public.decide_family(tests.u('c1'), 'approve', null)$$, '22023', null, 'cannot decide on a student');
select throws_ok($$select public.decide_family(tests.u('b1'), 'decline', null)$$, '22023', null, 'decline needs a reason');
select is(public.decide_family(tests.u('b1'), 'ask_more', 'Please confirm your child''s school.'), 'ok', 'ask for more recorded');
select is((select count(*)::int from public.pending_families()), 2, 'ask for more keeps the family in the queue');
select is(public.decide_family(tests.u('b1'), 'approve', null), 'ok', 'approve recorded');
select is(public.decide_family(tests.u('b2'), 'decline', 'Could not confirm the parent.'), 'ok', 'decline recorded');
reset role;
select is((select status::text from public.profiles where id = tests.u('b1')), 'active', 'approved parent is active');
select is((select status::text from public.profiles where id = tests.u('b2')), 'suspended', 'declined parent is not active');
select is((select count(*)::int from public.family_reviews where decision = 'approve' and parent_id = tests.u('b1') and decided_by = tests.u('a1')), 1, 'approval stored with who');
select is((select count(*)::int from public.audit_log where actor = tests.u('a1') and action = 'family_approve'), 1, 'approval audited');
select is((select count(*)::int from public.audit_log where actor = tests.u('a1') and action = 'family_decline'), 1, 'decline audited');
select tests.as_user('a1', 'aal2');
select is((select count(*)::int from public.pending_families()), 0, 'decided families leave the queue');

-- the review table has no client writes and no council reads
select tests.as_user('d1', 'aal2');
select throws_ok($$select * from public.family_reviews$$, '42501', null, 'council cannot read review rows');
select tests.as_user('a1', 'aal2');
select throws_ok($$insert into public.family_reviews (parent_id, decision, decided_by) values (tests.u('b1'), 'approve', tests.u('a1'))$$, '42501', null, 'operator cannot write the table directly');

select * from finish();
rollback;
