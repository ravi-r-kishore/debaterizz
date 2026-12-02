-- T-021 pgTAP: invite codes. Reuse fails, expired fails, brute force is limited.
begin;
select no_plan();

create schema tests;
grant usage on schema tests to public;
create function tests.u(t text) returns uuid language sql immutable as
  $$ select ('00000000-0000-0000-0000-0000000000' || t)::uuid $$;
create function tests.as_user(t text) returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', tests.u(t), 'role', 'authenticated')::text, true);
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
delete from public.families;
delete from public.profiles;
delete from auth.users;

insert into auth.users (id, instance_id, aud, role)
select tests.u(x), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated'
from unnest(array['a1','b1','b2','b3','b4','c1']) as x;
insert into public.profiles (id, role, status, display_name) values
  (tests.u('a1'), 'student', 'active', 'Student One'),
  (tests.u('b1'), 'parent',  'active', 'Parent One'),
  (tests.u('b2'), 'parent',  'active', 'Parent Two'),
  (tests.u('b3'), 'parent',  'active', 'Parent Three'),
  (tests.u('b4'), 'parent',  'active', 'Parent Four'),
  (tests.u('c1'), 'council', 'active', 'Council One');

-- Issuing
select tests.as_user('a1');
select throws_ok($$select public.issue_invite()$$, '42501', null, 'a student cannot issue an invite');
select tests.as_anon();
select throws_ok($$select public.issue_invite()$$, '42501', null, 'anon cannot issue an invite');
select throws_ok($$select public.redeem_invite('ABCDEFGHJK')$$, '42501', null, 'anon cannot redeem an invite');

select tests.as_user('c1');
create temp table issued (code text);
grant all on issued to public;
insert into issued select public.issue_invite() from generate_series(1, 6);
select is((select count(distinct code)::int from issued), 6, 'council issues distinct codes');
select ok((select bool_and(code ~ '^[A-HJ-NP-Z2-9]{10}$') from issued), 'codes are 10 random unambiguous characters');
select ok((select bool_and(expires_at between now() + interval '13 days 23 hours' and now() + interval '14 days 1 hour')
  from public.invites where code in (select code from issued)), 'codes expire in 14 days');
select throws_ok($$insert into public.invites (code, issued_by) values ('ABCDEFGHJK', tests.u('c1'))$$, '42501', null,
  'council cannot insert codes directly, only through issue_invite');

-- Redeeming
select tests.as_user('b1');
select is(public.redeem_invite((select code from issued limit 1 offset 0)), 'ok', 'a valid code redeems');
select is((select used_by from public.invites where code = (select code from issued limit 1 offset 0)), null,
  'a parent cannot read invite rows');
select tests.as_user('c1');
select is((select used_by from public.invites where code = (select code from issued limit 1 offset 0)), tests.u('b1'),
  'redeeming records who used the code');
select tests.as_user('b2');
select is(public.redeem_invite((select code from issued limit 1 offset 0)), 'invalid', 'a used code cannot be reused');
select is(public.redeem_invite(lower((select code from issued limit 1 offset 1))), 'ok', 'codes are case-insensitive');
select is(public.redeem_invite('  ' || (select code from issued limit 1 offset 2) || ' '), 'ok', 'spaces around a code are ignored');

-- Expired
reset role;
update public.invites set expires_at = now() - interval '1 minute'
  where code = (select code from issued limit 1 offset 3);
select tests.as_user('b3');
select is(public.redeem_invite((select code from issued limit 1 offset 3)), 'invalid', 'an expired code fails');
select is(public.redeem_invite('NOSUCHCODE'), 'invalid', 'an unknown code fails');
select is(public.redeem_invite(null), 'invalid', 'a null code fails');
select is(public.redeem_invite('short'), 'invalid', 'a malformed code fails');

-- Brute force: five wrong guesses lock this user out, even for a valid code.
select is(public.redeem_invite('WRONGCODE2'), 'invalid', 'wrong guess 5 (4 earlier in this user''s run counted)');
select is(public.redeem_invite((select code from issued limit 1 offset 4)), 'locked', 'locked after repeated wrong guesses');
select tests.as_user('c1');
select is((select used_by from public.invites where code = (select code from issued limit 1 offset 4)), null,
  'a locked-out user did not consume the valid code');
select tests.as_user('b4');
select is(public.redeem_invite((select code from issued limit 1 offset 4)), 'ok', 'another user is not affected by the lockout');

-- Attempt log is private
select throws_ok($$select * from public.invite_attempts$$, '42501', null, 'users cannot read the attempt log');
select throws_ok($$select * from public.invite_attempts$$, '42501', null, 'parents cannot read the attempt log (again, as b4)');

select * from finish();
rollback;
