-- T-053 pgTAP: the Meet link. Only a rostered moderator (or acting council) sets it; only
-- https://meet.google.com/xxx-xxxx-xxx is accepted; only rostered users and council can read it,
-- by any route. Fake data only.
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
delete from public.motions;
delete from public.consents;
delete from public.families;
delete from public.profiles;
delete from auth.users;

-- d1 council; 11 moderator; 12 speaker; 13 outsider student; c1 judge mentor; c2 outsider mentor
insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at)
select tests.u(x), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', x || '@example.invalid', now()
from unnest(array['d1','11','12','13','c1','c2']) as x;
insert into public.profiles (id, role, status, display_name, grade) values
  (tests.u('11'), 'student', 'active', 'Student Eleven', 11),
  (tests.u('12'), 'student', 'active', 'Student Twelve', 9),
  (tests.u('13'), 'student', 'active', 'Student Thirteen', 9),
  (tests.u('d1'), 'council', 'active', 'Council One', 11),
  (tests.u('c1'), 'mentor', 'active', 'Mentor One', null),
  (tests.u('c2'), 'mentor', 'active', 'Mentor Two', null);
insert into public.motions (id, text, status) values (tests.u('a1'), 'This house approves fake motions', 'approved');
insert into public.debates (id, motion_id, starts_at, status) values
  (tests.u('b1'), tests.u('a1'), now() + interval '3 days', 'scheduled'),
  (tests.u('b2'), tests.u('a1'), now() - interval '3 days', 'finished');
insert into public.debate_roles (debate_id, user_id, role, side, position) values
  (tests.u('b1'), tests.u('11'), 'moderator', null, null),
  (tests.u('b1'), tests.u('12'), 'speaker', 'prop', 1),
  (tests.u('b1'), tests.u('c1'), 'judge', null, null),
  (tests.u('b2'), tests.u('11'), 'moderator', null, null);

-- who may set
select tests.as_user('12');
select throws_ok(format($$select public.set_meet_link(%L, 'https://meet.google.com/abc-defg-hij')$$, tests.u('b1')), '42501', null, 'a speaker cannot set the link');
select tests.as_user('c1');
select throws_ok(format($$select public.set_meet_link(%L, 'https://meet.google.com/abc-defg-hij')$$, tests.u('b1')), '42501', null, 'a judge cannot set the link');
select tests.as_user('13');
select throws_ok(format($$select public.set_meet_link(%L, 'https://meet.google.com/abc-defg-hij')$$, tests.u('b1')), '42501', null, 'an outsider cannot set the link');
select tests.as_user('d1', 'aal1');
select throws_ok(format($$select public.set_meet_link(%L, 'https://meet.google.com/abc-defg-hij')$$, tests.u('b1')), '42501', null, 'council without the authenticator step cannot set it');

-- what is accepted
select tests.as_user('11');
select lives_ok(format($$select public.set_meet_link(%L, 'https://meet.google.com/abc-defg-hij')$$, tests.u('b1')), 'moderator sets a good link');
select throws_ok(format($$select public.set_meet_link(%L, 'http://meet.google.com/abc-defg-hij')$$, tests.u('b1')), '22023', null, 'http is refused');
select throws_ok(format($$select public.set_meet_link(%L, 'https://meet.google.com.evil.example/abc-defg-hij')$$, tests.u('b1')), '22023', null, 'look-alike host refused');
select throws_ok(format($$select public.set_meet_link(%L, 'https://evil.example/https://meet.google.com/abc-defg-hij')$$, tests.u('b1')), '22023', null, 'embedded link refused');
select throws_ok(format($$select public.set_meet_link(%L, 'https://meet.google.com/abc-defg-hij?x=1')$$, tests.u('b1')), '22023', null, 'query string refused');
select throws_ok(format($$select public.set_meet_link(%L, 'https://meet.google.com/abc-defg-hij ')$$, tests.u('b1')), '22023', null, 'trailing space refused');
select throws_ok(format($$select public.set_meet_link(%L, 'https://user@meet.google.com/abc-defg-hij')$$, tests.u('b1')), '22023', null, 'credentials in the link refused');
select throws_ok(format($$select public.set_meet_link(%L, 'javascript:alert(1)')$$, tests.u('b1')), '22023', null, 'script link refused');
select throws_ok(format($$select public.set_meet_link(%L, 'https://meet.google.com/abc')$$, tests.u('b1')), '22023', null, 'bad code shape refused');
select is(public.get_meet_link(tests.u('b1')), 'https://meet.google.com/abc-defg-hij', 'the good link is still the stored one');
select throws_ok(format($$select public.set_meet_link(%L, 'https://meet.google.com/abc-defg-hij')$$, tests.u('b2')), 'P0001', null, 'not for a finished debate');

-- the table cannot be used to bypass the check
select tests.as_user('d1');
select throws_ok(format($$update public.debates set meet_link = 'https://evil.example/x' where id = %L$$, tests.u('b1')), '22023', null, 'council direct update with a bad link is refused');
select lives_ok(format($$update public.debates set meet_link = 'https://meet.google.com/zzz-zzzz-zzz' where id = %L$$, tests.u('b1')), 'council direct update with a good link works');
select lives_ok(format($$update public.debates set starts_at = starts_at where id = %L$$, tests.u('b1')), 'other updates are not affected by the link check');
select lives_ok(format($$select public.set_meet_link(%L, 'https://meet.google.com/abc-defg-hij')$$, tests.u('b1')), 'acting council can set it');
select lives_ok(format($$select public.set_meet_link(%L, null)$$, tests.u('b1')), 'a link can be cleared');
select is(public.get_meet_link(tests.u('b1')), null, 'cleared');
select lives_ok(format($$select public.set_meet_link(%L, 'https://meet.google.com/abc-defg-hij')$$, tests.u('b1')), 'set again');

-- reading: rostered and council only, by every route
select tests.as_user('12');
select is(public.get_meet_link(tests.u('b1')), 'https://meet.google.com/abc-defg-hij', 'rostered speaker reads it');
select tests.as_user('c1');
select is(public.get_meet_link(tests.u('b1')), 'https://meet.google.com/abc-defg-hij', 'rostered judge reads it');
select tests.as_user('13');
select is(public.get_meet_link(tests.u('b1')), null, 'a non-rostered student gets null');
select throws_ok($$select meet_link from public.debates$$, '42501', null, 'cannot select the column directly');
select throws_ok($$select * from public.debates$$, '42501', null, 'select * on debates is refused too');
select is((select count(*)::int from public.list_debates('upcoming') l where to_jsonb(l)::text like '%meet.google%'), 0, 'the list does not carry it');
select is((select count(*)::int from public.debate_roster(tests.u('b1')) l where to_jsonb(l)::text like '%meet.google%'), 0, 'the roster does not carry it');
select is((select count(*)::int from public.my_signup(tests.u('b1'))), 0, 'my_signup is empty for an outsider');
select tests.as_user('c2');
select is(public.get_meet_link(tests.u('b1')), null, 'a non-rostered mentor gets null');
select throws_ok($$select meet_link from public.debates$$, '42501', null, 'mentor cannot select the column directly');
reset role;
set local role anon;
select throws_ok(format($$select public.get_meet_link(%L)$$, tests.u('b1')), '42501', null, 'anon cannot read it');
select throws_ok(format($$select public.set_meet_link(%L, 'https://meet.google.com/abc-defg-hij')$$, tests.u('b1')), '42501', null, 'anon cannot set it');

-- audit
reset role;
select ok((select count(*)::int from public.audit_log where action = 'meet_link_set') >= 3, 'setting the link is audited');
select is((select count(*)::int from public.audit_log where action = 'meet_link_set' and target like '%meet.google%'), 0, 'the audit row does not contain the link');

select * from finish();
rollback;
