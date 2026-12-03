-- T-093e pgTAP: hidden by council (escalate), takedown with a second adult and a 90-day restricted copy,
-- outside complaints, reports over 48 hours. Fake data only.
begin;
select no_plan();

create schema tests;
grant usage on schema tests to public;
create function tests.u(t text) returns uuid language sql immutable as
  $$ select ('00000000-0000-0000-0000-0000000000' || t)::uuid $$;
create function tests.as_user(t text, aal text default 'aal2') returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', tests.u(t), 'role', 'authenticated', 'aal', aal)::text, true);
  perform set_config('request.jwt.claim.sub', tests.u(t)::text, true);
  execute 'set local role authenticated';
end $$;
grant execute on all functions in schema tests to public;

delete from public.staff_seats;
delete from public.families;
delete from public.debates;
delete from public.motions;
delete from public.profiles;
delete from auth.users;

insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at)
select tests.u(x), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', x || '@example.invalid', now()
from unnest(array['31','32','41','51','52']) as x;
insert into public.profiles (id, role, status, display_name, grade)
select tests.u(x),
  case when x in ('51','52') then 'operator' when x = '41' then 'council' else 'student' end::public.user_role,
  'active', 'Person ' || x, case when x in ('31','32') then 10 end
from unnest(array['31','32','41','51','52']) as x;
insert into public.staff_seats (profile_id, seat) values (tests.u('51'), 'operator'), (tests.u('52'), 'deputy');

insert into public.motions (id, text, status, submitted_by) values
  (tests.u('a1'), 'This house approves fake hidden motions', 'hidden', tests.u('31')),
  (tests.u('a2'), 'This house approves fake takedown motions', 'approved', tests.u('31')),
  (tests.u('a3'), 'This house approves fake dossier motions', 'approved', tests.u('32'));
insert into public.dossiers (id, motion_id, body_md, status, author_id) values (tests.u('d1'), tests.u('a3'), 'Fake dossier body to remove', 'approved', tests.u('32'));
insert into public.dossier_versions (dossier_id, version, body_md) values (tests.u('d1'), 2, 'Fake older body')
  on conflict do nothing;
insert into public.reports (id, item_type, item_id, reporter_id, category, created_at) values
  (tests.u('c1'), 'motion', tests.u('a1'), tests.u('32'), 'rude', now() - interval '1 hour'),
  (tests.u('c2'), 'motion', tests.u('a3'), tests.u('31'), 'rude', now() - interval '3 days'),
  (tests.u('c3'), 'motion', tests.u('a2'), tests.u('31'), 'other', now() - interval '1 hour');
insert into public.report_actions (id, report_id, actor, action, reason, item_type, item_id)
  overriding system value values (9001, tests.u('c1'), tests.u('41'), 'hide', 'Rude', 'motion', tests.u('a1'));

-- ---------- hidden by council: escalate ----------
select tests.as_user('41');
select throws_ok($$select public.hidden_review(9001, 'escalate')$$, '42501', null, 'council cannot review its own hides');
select tests.as_user('51');
select throws_ok($$select public.hidden_review(9001, 'banish')$$, '22023', null, 'unknown decision refused');
select public.hidden_review(9001, 'escalate');
select is((select status::text from public.motions where id = tests.u('a1')), 'hidden', 'escalate leaves the item hidden');
select ok((select count(*) from public.escalations_list() where source = 'report') = 1, 'the escalation is on the list');
select throws_ok($$select public.hidden_review(9001, 'confirm')$$, 'P0001', null, 'a reviewed hide cannot be reviewed again');

-- ---------- takedown needs a second adult ----------
select tests.as_user('41');
select throws_ok($$select public.takedown_request('motion', tests.u('a2'), 'Names a real person, must go')$$, '42501', null, 'council cannot request a takedown');
select tests.as_user('51');
select throws_ok($$select public.takedown_request('motion', tests.u('a2'), 'short')$$, 'P0001', null, 'a reason is required');
select throws_ok($$select public.takedown_request('photo', tests.u('a2'), 'Names a real person, must go')$$, '22023', null, 'photos are not handled here');
create temp table t_td (id bigint);
grant all on t_td to public;
insert into t_td select public.takedown_request('motion', tests.u('a2'), 'Names a real person, must go');
select throws_ok($$select public.takedown_request('motion', tests.u('a2'), 'Names a real person, must go')$$, '22023', null, 'one waiting takedown per item');
select is((select text from public.motions where id = tests.u('a2')), 'This house approves fake takedown motions', 'nothing is removed before the second adult confirms');
select throws_ok(format('select public.takedown_confirm(%s)', (select id from t_td)), '42501', null, 'the requester cannot confirm');
select tests.as_user('41');
select throws_ok(format('select public.takedown_confirm(%s)', (select id from t_td)), '42501', null, 'council cannot confirm');
select tests.as_user('52');
select is((select count(*)::int from public.takedown_pending()), 1, 'the Deputy sees it waiting');
select public.takedown_confirm((select id from t_td));
select is((select text from public.motions where id = tests.u('a2')), '[Removed]', 'the text is gone from the motion');
select is((select status::text from public.motions where id = tests.u('a2')), 'hidden', 'and it stays hidden');
reset role;
select is((select status::text from public.reports where id = tests.u('c3')), 'actioned', 'open reports on the item are closed');
select is((select copy from public.takedown_copies where item_id = tests.u('a2')), 'This house approves fake takedown motions', 'a restricted copy is kept');
select ok((select delete_after from public.takedown_copies where item_id = tests.u('a2')) > now() + interval '89 days', 'for 90 days');
select ok(not exists (select 1 from public.audit_log where target like '%takedown motions%'), 'the audit log never holds the text');
select tests.as_user('41');
select throws_ok($$select * from public.takedown_copies_list()$$, '42501', null, 'council cannot list copies');
select throws_ok($$select count(*) from public.takedown_copies$$, '42501', null, 'the copy table is closed');
select tests.as_user('51');
select is((select count(*)::int from public.takedown_copies_list()), 1, 'the Operator lists copies');
select throws_ok(format('select public.takedown_copy_get(%s, ''x'')', (select id from public.takedown_copies_list() limit 1)), 'P0001', null, 'reading a copy needs a reason');
select is((public.takedown_copy_get((select id from public.takedown_copies_list() limit 1), 'Dispute from the parent'))->>'copy',
  'This house approves fake takedown motions', 'the copy can be read with a reason');
reset role;
select ok(exists (select 1 from public.audit_log where action = 'takedown_copy_viewed'), 'reading a copy is logged');

-- a dossier loses its versions too
select tests.as_user('51');
create temp table t_td2 (id bigint);
grant all on t_td2 to public;
insert into t_td2 select public.takedown_request('dossier', tests.u('d1'), 'Personal details in the text');
select tests.as_user('52');
select public.takedown_confirm((select id from t_td2));
reset role;
select is((select body_md from public.dossiers where id = tests.u('d1')), '', 'dossier body blanked');
select is((select count(*)::int from public.dossier_versions where dossier_id = tests.u('d1')), 0, 'dossier history deleted');

-- a cancelled request does nothing
select tests.as_user('51');
create temp table t_td3 (id bigint);
grant all on t_td3 to public;
insert into t_td3 select public.takedown_request('motion', tests.u('a1'), 'Changed my mind later on');
select public.takedown_cancel((select id from t_td3));
select tests.as_user('52');
select throws_ok(format('select public.takedown_confirm(%s)', (select id from t_td3)), '22023', null, 'a cancelled takedown cannot be confirmed');

-- the 90-day purge
reset role;
select is(public.takedown_purge(now()), 0, 'nothing to purge yet');
select is(public.takedown_purge(now() + interval '91 days'), 2, 'copies are deleted after 90 days');
select is((select count(*)::int from public.takedown_copies), 0, 'none left');
select tests.as_user('51');
select throws_ok($$select public.takedown_purge(now())$$, '42501', null, 'a signed-in person cannot run the purge');

-- ---------- outside complaints ----------
reset role;
set local role anon;
select lives_ok($$select public.submit_outside_complaint('There is something wrong on the site', 'https://example.invalid/x', null)$$, 'anyone can send a complaint');
select throws_ok($$select public.submit_outside_complaint('short', null, null)$$, '22023', null, 'too short is refused');
select throws_ok($$select * from public.outside_complaints_list()$$, '42501', null, 'anon cannot read complaints');
reset role;
select tests.as_user('41');
select throws_ok($$select * from public.outside_complaints_list()$$, '42501', null, 'council cannot read complaints');
select tests.as_user('51');
select is((select count(*)::int from public.outside_complaints_list()), 1, 'the Operator reads it');
select ok((select count(*) from public.escalations_list() where source = 'outside_complaint') = 1, 'it lands in the escalations list');
select public.outside_complaint_escalate((select id from public.outside_complaints_list() limit 1), 2);
select ok((select count(*) from public.escalations_list() where source = 'outside') = 1, 'escalating makes an incident record');
select ok((select count(*) from public.escalations_list() where source = 'outside_complaint') = 0, 'and it leaves the unanswered list');
reset role;
insert into public.outside_complaints (about, created_at) select 'old fake complaint ' || g, now() - interval '30 minutes' from generate_series(1, 19) g;
set local role anon;
select throws_ok($$select public.submit_outside_complaint('Another fake complaint here', null, null)$$, 'P0001', null, 'the form is rate limited');
reset role;

-- ---------- reports over 48 hours ----------
select tests.as_user('41');
select throws_ok($$select * from public.reports_over_48h()$$, '42501', null, 'the list is for the two adults');
select tests.as_user('51');
select is((select count(*)::int from public.reports_over_48h()), 1, 'only the old open report is listed');

select * from finish();
rollback;
