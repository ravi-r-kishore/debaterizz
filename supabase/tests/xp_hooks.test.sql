-- T-143b pgTAP: XP for sign-up, approved motion and approved dossier. Once only, students only. Fake data only.
begin;
select no_plan();

create function pg_temp.u(t text) returns uuid language sql immutable as
  $$ select ('00000000-0000-0000-0000-0000000000' || t)::uuid $$;

delete from public.results;
delete from public.debates;
delete from public.motions;
delete from public.families;
delete from public.profiles;
delete from auth.users;

insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at)
select pg_temp.u(x), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', x || '@example.invalid', now()
from unnest(array['31','32','51']) as x;
insert into public.profiles (id, role, status, display_name, grade)
select pg_temp.u(x), case when x = '51' then 'council' else 'student' end::public.user_role, 'active', 'Person ' || x,
  case when x = '51' then null else 10 end
from unnest(array['31','32','51']) as x;

insert into public.motions (id, text, status, submitted_by)
values ('10000000-0000-0000-0000-000000000001', 'This house would test XP hooks', 'submitted', pg_temp.u('31')),
       ('10000000-0000-0000-0000-000000000002', 'This house would not pay council', 'submitted', pg_temp.u('51'));
insert into public.debates (id, motion_id, status, starts_at)
values ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'scheduled', now() + interval '1 day');

-- sign-up
insert into public.signups (debate_id, user_id) values ('20000000-0000-0000-0000-000000000001', pg_temp.u('31'));
select is((select points from public.xp_events where user_id = pg_temp.u('31') and kind = 'signup'), 10,
  'sign-up gives the default 10 XP');
insert into public.signups (debate_id, user_id) values ('20000000-0000-0000-0000-000000000001', pg_temp.u('51'));
select is((select count(*)::int from public.xp_events where user_id = pg_temp.u('51')), 0, 'council gets no XP');

-- approved motion
update public.motions set status = 'approved' where id = '10000000-0000-0000-0000-000000000001';
select is((select points from public.xp_events where user_id = pg_temp.u('31') and kind = 'motion'), 15,
  'approved motion gives 15 XP to the submitter');
update public.motions set status = 'submitted' where id = '10000000-0000-0000-0000-000000000001';
update public.motions set status = 'approved' where id = '10000000-0000-0000-0000-000000000001';
select is((select count(*)::int from public.xp_events where user_id = pg_temp.u('31') and kind = 'motion'), 1,
  'approving again does not pay twice');
update public.motions set status = 'approved' where id = '10000000-0000-0000-0000-000000000002';
select is((select count(*)::int from public.xp_events where user_id = pg_temp.u('51')), 0, 'non-student submitter gets nothing');

-- approved dossier
insert into public.dossiers (id, motion_id, body_md, status, author_id)
values ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Body', 'submitted', pg_temp.u('32'));
select is((select count(*)::int from public.xp_events where user_id = pg_temp.u('32')), 0, 'no XP before approval');
update public.dossiers set status = 'approved' where id = '30000000-0000-0000-0000-000000000001';
select is((select points from public.xp_events where user_id = pg_temp.u('32') and kind = 'dossier'), 25,
  'approved dossier gives 25 XP to the author');
update public.dossiers set body_md = 'Body 2' where id = '30000000-0000-0000-0000-000000000001';
select is((select count(*)::int from public.xp_events where user_id = pg_temp.u('32') and kind = 'dossier'), 1,
  'editing an approved dossier does not pay again');

-- setting is honoured
insert into public.settings (key, value) values ('xp_dossier', '0'::jsonb)
  on conflict (key) do update set value = excluded.value;
insert into public.dossiers (id, motion_id, body_md, status, author_id)
values ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'B', 'submitted', pg_temp.u('31'));
update public.dossiers set status = 'approved' where id = '30000000-0000-0000-0000-000000000002';
select is((select points from public.xp_events where user_id = pg_temp.u('31') and kind = 'dossier'), 0,
  'setting changes the amount without code changes');

select * from finish();
rollback;
