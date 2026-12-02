-- T-042c pgTAP: blocked-domain list and evidence link rules. Council can add, only the operator can
-- remove, everyone signed in can read; dossier bodies cannot link to a blocked domain (or a subdomain
-- of it) and cannot carry a user:password in a link. The server never fetches links.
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

insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at)
select tests.u(x), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', x || '@example.invalid', now()
from unnest(array['d1','e1','a1']) as x;
insert into public.profiles (id, role, status, display_name, grade) values
  (tests.u('d1'), 'council', 'active', 'Council One', 11),
  (tests.u('e1'), 'student', 'active', 'Student One', 9),
  (tests.u('a1'), 'operator', 'active', 'Operator', null);
insert into public.motions (id, text, status, submitted_by) values
  ('00000000-0000-0000-0000-00000000b001', 'This house would check links', 'approved', tests.u('d1'));

-- Who can change the list.
select tests.as_user('e1');
select throws_ok($$insert into public.blocked_domains (domain, added_by) values ('bad.example', tests.u('e1'))$$,
  '42501', null, 'a student cannot add a blocked domain');
select tests.as_user('d1');
select lives_ok($$insert into public.blocked_domains (domain, added_by) values ('bad.example', tests.u('d1'))$$,
  'council can add a blocked domain');
select throws_ok($$insert into public.blocked_domains (domain, added_by) values ('https://bad2.example/', tests.u('d1'))$$,
  '23514', null, 'a domain must be a bare host name');
select throws_ok($$insert into public.blocked_domains (domain, added_by) values ('Upper.Example', tests.u('d1'))$$,
  '23514', null, 'a domain must be lower case');
select throws_ok($$insert into public.blocked_domains (domain, added_by) values ('forged.example', tests.u('e1'))$$,
  '42501', null, 'added_by must be the caller');
delete from public.blocked_domains where domain = 'bad.example';
select tests.as_user('e1');
select is((select count(*)::int from public.blocked_domains), 1, 'council cannot remove a blocked domain');
select tests.as_user('a1');
select lives_ok($$insert into public.blocked_domains (domain, added_by) values ('worse.example', tests.u('a1'))$$,
  'operator can add too');
select tests.as_user('e1');
select is((select count(*)::int from public.blocked_domains), 2, 'students can read the list');

-- Links in dossier bodies.
select lives_ok($$insert into public.dossiers (motion_id, body_md, status, author_id)
  values ('00000000-0000-0000-0000-00000000b001', 'See [ok](https://fine.example/a)', 'draft', tests.u('e1'))$$,
  'an ordinary https link is fine');
select throws_ok($$update public.dossiers set body_md = 'See [x](https://bad.example/page)' where author_id = tests.u('e1')$$,
  '23514', null, 'a blocked domain is refused');
select throws_ok($$update public.dossiers set body_md = 'See [x](https://www.bad.example/page)' where author_id = tests.u('e1')$$,
  '23514', null, 'a subdomain of a blocked domain is refused');
select throws_ok($$update public.dossiers set body_md = 'See [x](https://BAD.example)' where author_id = tests.u('e1')$$,
  '23514', null, 'upper case does not get round the list');
select lives_ok($$update public.dossiers set body_md = 'See [x](https://notbad.example/p)' where author_id = tests.u('e1')$$,
  'a different domain that only ends the same way is fine');
select throws_ok($$update public.dossiers set body_md = 'See [x](https://user:pw@fine.example/p)' where author_id = tests.u('e1')$$,
  '23514', null, 'a link with a user name or password is refused');
select throws_ok($$update public.dossiers set body_md = 'See [x](https://fine.example@bad.example/p)' where author_id = tests.u('e1')$$,
  '23514', null, 'the user@host trick is refused');

-- Operator removes.
select tests.as_user('a1');
delete from public.blocked_domains where domain = 'bad.example';
select is((select count(*)::int from public.blocked_domains), 1, 'the operator can remove a blocked domain');

select * from finish();
rollback;
