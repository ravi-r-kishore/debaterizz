-- T-054 pgTAP: weekly invite and role mail candidates. Service role only; parents get the mail for
-- their children; unsubscribed or already-sent parents are skipped; children have no address.
begin;
select no_plan();

create schema tests;
grant usage on schema tests to public;
create function tests.u(t text) returns uuid language sql immutable as
  $$ select ('00000000-0000-0000-0000-' || substr(md5(t), 1, 12))::uuid $$;
create function tests.as_user(t text) returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', tests.u(t), 'role', 'authenticated', 'aal', 'aal1')::text, true);
  perform set_config('request.jwt.claim.sub', tests.u(t)::text, true);
  execute 'set local role authenticated';
end $$;
grant execute on all functions in schema tests to public;

delete from public.debate_roles;
delete from public.debates;
delete from public.motions;
delete from public.consents;
delete from public.families;
delete from public.profiles;

insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at)
select tests.u(x), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
       case when x like 's%' then null else x || '@example.invalid' end, now()
from unnest(array['p1','p2','s1','s2','s3','m1']) as x;
insert into public.profiles (id, role, status, display_name, grade) values
  (tests.u('p1'), 'parent', 'active', 'Parent One', null),
  (tests.u('p2'), 'parent', 'active', 'Parent Two', null),
  (tests.u('s1'), 'student', 'active', 'Student 1', 7),
  (tests.u('s2'), 'student', 'active', 'Student 2', 8),
  (tests.u('s3'), 'student', 'active', 'Student 3', 9),
  (tests.u('m1'), 'mentor', 'active', 'Mentor 1', null);
insert into public.families (parent_id, child_id, consented_at) values
  (tests.u('p1'), tests.u('s1'), now()),
  (tests.u('p2'), tests.u('s2'), now());
insert into public.families (parent_id, child_id, consented_at, revoked_at) values
  (tests.u('p2'), tests.u('s3'), now(), now());
insert into public.motions (id, text, status) values (tests.u('a1'), 'This house tests fake mail', 'approved');
insert into public.debates (id, motion_id, starts_at, status) values
  (tests.u('b1'), tests.u('a1'), now() + interval '3 days', 'scheduled'),
  (tests.u('b2'), tests.u('a1'), now() + interval '30 days', 'scheduled'),
  (tests.u('b3'), tests.u('a1'), now() + interval '2 days', 'cancelled');
insert into public.debate_roles (debate_id, user_id, role, side, position) values
  (tests.u('b1'), tests.u('s1'), 'speaker', 'prop', 1),
  (tests.u('b1'), tests.u('s3'), 'speaker', 'opp', 1),
  (tests.u('b1'), tests.u('m1'), 'judge', null, null);

-- who can call it
select tests.as_user('p1');
select throws_ok($$select * from public.pending_mail('invite', 10)$$, '42501', null, 'a parent cannot list mail');
select throws_ok($$select * from public.email_unsubscribes$$, '42501', null, 'unsubscribe table is not readable');
select throws_ok($$select * from public.email_sends$$, '42501', null, 'send record is not readable');
reset role;
set local role anon;
select throws_ok($$select * from public.pending_mail('invite', 10)$$, '42501', null, 'anon cannot list mail');
reset role;

-- invites: one per parent with live consent, only debates inside 7 days, never cancelled ones
set local role service_role;
select is((select count(*)::int from public.pending_mail('invite', 10) where debate_id = tests.u('b1')), 2, 'two parents get the invite');
select is((select count(*)::int from public.pending_mail('invite', 10) where debate_id = tests.u('b2')), 0, 'nothing for a debate 30 days away');
select is((select count(*)::int from public.pending_mail('invite', 10) where debate_id = tests.u('b3')), 0, 'nothing for a cancelled debate');
select is((select count(*)::int from public.pending_mail('invite', 1)), 1, 'the limit is respected');
select ok(not exists (select 1 from public.pending_mail('invite', 10) where email is null), 'every row has an address');
select is((select count(*)::int from public.pending_mail('role', 10)), 2, 'role mail: one parent for s1, the mentor himself (s3 consent revoked)');
select is((select email from public.pending_mail('role', 10) where user_id = tests.u('m1')), 'm1@example.invalid', 'a mentor is mailed directly');
select is((select count(*)::int from public.pending_mail('role', 10) where user_id = tests.u('s3')), 0, 'revoked consent: no mail about that child');
select is((select role_label from public.pending_mail('role', 10) where user_id = tests.u('s1')), 'speaker', 'the role is named');

-- unsubscribe
reset role;
select tests.as_user('p1');
select lives_ok($$select public.unsubscribe_weekly_invite()$$, 'a parent can unsubscribe');
select lives_ok($$select public.unsubscribe_weekly_invite()$$, 'unsubscribing twice is fine');
select is((select public.weekly_invite_on()), false, 'UX review: the parent sees the invite is off');
reset role;
set local role service_role;
select is((select count(*)::int from public.pending_mail('invite', 10)), 1, 'unsubscribed parent gets no invite');
select is((select count(*)::int from public.pending_mail('role', 10) where user_id = tests.u('s1')), 1, 'role mail still goes out (it is a service message)');

-- record a send; no repeats
select lives_ok(format($$select public.record_mail_sent(%L, 'invite', %L)$$, tests.u('p2'), tests.u('b1')), 'record a send');
select lives_ok(format($$select public.record_mail_sent(%L, 'invite', %L)$$, tests.u('p2'), tests.u('b1')), 'recording twice is fine');
select is((select count(*)::int from public.pending_mail('invite', 10)), 0, 'sent mail is not offered again');
select is((select public.mail_sent_today()), 1, 'one send counted today');

-- resubscribe
reset role;
select tests.as_user('p1');
select lives_ok($$select public.resubscribe_weekly_invite()$$, 'a parent can resubscribe');
select is((select public.weekly_invite_on()), true, 'UX review: the parent sees the invite is on again');
select tests.as_user('m1');
select is((select public.weekly_invite_on()), null, 'UX review: a non-parent gets no answer');
reset role;
select tests.as_user('p1');
reset role;
set local role service_role;
select is((select count(*)::int from public.pending_mail('invite', 10)), 1, 'resubscribed parent is offered the invite again');

select * from finish();
rollback;
