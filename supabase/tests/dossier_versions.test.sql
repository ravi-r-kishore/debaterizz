-- T-042b pgTAP: dossier version history. Written only by the trigger; readable only with the dossier;
-- a new version at most every 5 minutes while drafting, and always when the status changes.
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
from unnest(array['d1','e1','e2']) as x;
insert into public.profiles (id, role, status, display_name, grade) values
  (tests.u('d1'), 'council', 'active', 'Council One', 11),
  (tests.u('e1'), 'student', 'active', 'Student One', 9),
  (tests.u('e2'), 'student', 'active', 'Student Two', 9);
insert into public.motions (id, text, status, submitted_by) values
  ('00000000-0000-0000-0000-00000000b001', 'This house would keep versions', 'approved', tests.u('d1'));

select tests.as_user('e1');
select lives_ok($$insert into public.dossiers (motion_id, body_md, status, author_id, side, level)
  values ('00000000-0000-0000-0000-00000000b001', 'v1', 'draft', tests.u('e1'), 'opposition', 'senior')$$,
  'the author can save side and level');
select is((select count(*)::int from public.dossier_versions), 1, 'creating a draft writes version 1');

-- Rapid autosaves do not flood the history.
update public.dossiers set body_md = 'v1 edited' where author_id = tests.u('e1');
update public.dossiers set body_md = 'v1 edited again' where author_id = tests.u('e1');
select is((select count(*)::int from public.dossier_versions), 1, 'quick edits stay in one version');

-- After five minutes the next save is a new version.
reset role;
update public.dossier_versions set at = now() - interval '6 minutes';
select tests.as_user('e1');
update public.dossiers set body_md = 'v2 text' where author_id = tests.u('e1');
select is((select max(version) from public.dossier_versions), 2, 'an edit after 5 minutes is version 2');
select is((select body_md from public.dossier_versions where version = 2), 'v2 text', 'the version holds the text');

-- Nobody writes versions directly.
select throws_ok($$insert into public.dossier_versions (dossier_id, version, body_md)
  select id, 99, 'forged' from public.dossiers$$, '42501', null, 'the browser cannot insert versions');
select throws_ok($$update public.dossier_versions set body_md = 'rewritten'$$, '42501', null, 'the browser cannot rewrite versions');
select throws_ok($$delete from public.dossier_versions$$, '42501', null, 'the browser cannot delete versions');

-- A draft's history is as private as the draft.
select tests.as_user('e2');
select is((select count(*)::int from public.dossier_versions), 0, 'another student cannot see a draft''s versions');
select tests.as_user('d1');
select is((select count(*)::int from public.dossier_versions), 2, 'council can');

-- A status change always writes a version.
select tests.as_user('e1');
update public.dossiers set status = 'submitted' where author_id = tests.u('e1');
select is((select max(version) from public.dossier_versions), 3, 'submitting writes a version');

select * from finish();
rollback;
