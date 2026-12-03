-- T-093 pgTAP: operator tools base. Audit log viewer (filters, search, CSV), lookup reasons, monthly review tick,
-- council appointment with term dates. Admin tools need a seat and the authenticator app (aal2). Fake data only.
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
delete from public.profiles;
delete from auth.users;

insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at)
select tests.u(x), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', x || '@example.invalid', now()
from unnest(array['31','32','51','52','71']) as x;
insert into public.profiles (id, role, status, display_name, grade)
select tests.u(x), case when x in ('51','52') then 'operator' when x = '71' then 'parent' else 'student' end::public.user_role,
  'active', 'Person ' || x, case when x in ('31','32') then 10 end
from unnest(array['31','32','51','52','71']) as x;
insert into public.staff_seats (profile_id, seat) values (tests.u('51'), 'operator'), (tests.u('52'), 'deputy');
insert into public.families (parent_id, child_id, consented_at, consent_scope)
values (tests.u('71'), tests.u('31'), now(), '{"photo": false, "chat": false, "leaderboard": false, "council": true}'),
       (tests.u('71'), tests.u('32'), now(), '{"photo": false, "chat": false, "leaderboard": false}');

insert into public.audit_log (actor, action, target, at) values
  (tests.u('51'), 'decide_family', 'profiles:aaa', timestamptz '2027-01-05'),
  (tests.u('52'), 'set_council', 'profiles:bbb:on', timestamptz '2027-02-05'),
  (tests.u('52'), '=cmd|x', 'profiles:ccc', timestamptz '2027-03-05');

-- who may open the viewer
select tests.as_user('31');
select throws_ok($$select * from public.audit_log_search(null, null, null, null, null, null, 50, 0)$$, '42501', null, 'student cannot search the log');
select tests.as_user('51', 'aal1');
select throws_ok($$select * from public.audit_log_search(null, null, null, null, null, null, 50, 0)$$, '42501', null, 'operator without the authenticator cannot');
select tests.as_user('51');
select ok((select count(*) from public.audit_log_search(null, null, null, null, null, null, 50, 0)) >= 3, 'operator sees the log');
select is((select count(*)::int from public.audit_log_search(tests.u('52'), null, null, null, null, null, 50, 0)), 2, 'filter by actor');
select is((select count(*)::int from public.audit_log_search(null, 'set_council', null, null, null, null, 50, 0)), 1, 'filter by action');
select is((select count(*)::int from public.audit_log_search(null, null, null, timestamptz '2027-02-01', timestamptz '2027-02-28', null, 50, 0)), 1, 'filter by date');
select is((select count(*)::int from public.audit_log_search(null, null, null, null, null, '%', 50, 0)), 0, 'search text is escaped: a lone percent matches nothing');
select is((select count(*)::int from public.audit_log_search(null, null, null, null, null, 'bbb', 50, 0)), 1, 'search finds the target');
select is((select count(*)::int from public.audit_log_search(null, null, null, null, null, null, 1, 0)), 1, 'paging limit works');

-- CSV: header row, formula cells defanged, the export itself is logged
select ok(public.audit_log_csv(null, null, null, null, null, null) like 'id,at,actor,action,target%', 'csv has a header');
select ok(public.audit_log_csv(null, null, null, null, null, null) not like '%,"=cmd%', 'a cell starting with = is defanged');
select ok(public.audit_log_csv(null, null, null, null, null, null) like '%"''=cmd%', 'defanged with a leading quote');
select ok(exists (select 1 from public.audit_log where action = 'audit_export'), 'the export is logged');

-- the log cannot be edited or deleted, even by the operator
select throws_ok($$update public.audit_log set action = 'x'$$, null, null, 'operator cannot update the log');
select throws_ok($$delete from public.audit_log$$, null, null, 'operator cannot delete from the log');

-- lookup reasons
select tests.as_user('51');
select throws_ok($$select public.record_lookup(tests.u('31'), '')$$, 'P0001', null, 'no reason, no lookup');
select throws_ok($$select public.record_lookup(tests.u('31'), 'short')$$, 'P0001', null, 'a too-short reason is refused');
select lives_ok($$select public.record_lookup(tests.u('31'), 'Parent wrote in about a login problem')$$, 'a real reason is accepted');
select is((select count(*)::int from public.lookup_log(50, 0)), 1, 'the lookup shows in the viewer');
select is((select reason from public.lookup_log(50, 0) limit 1), 'Parent wrote in about a login problem', 'with its reason');
select tests.as_user('31');
select throws_ok($$select public.record_lookup(tests.u('32'), 'I am curious about this one')$$, '42501', null, 'student cannot record a lookup');
select throws_ok($$select * from public.lookup_log(50, 0)$$, '42501', null, 'student cannot read lookups');
select tests.as_user('51');
select throws_ok($$update public.lookup_reasons set reason = 'edited here'$$, null, null, 'lookups cannot be edited');

-- monthly review: the Deputy only, once a month, logged
select tests.as_user('51');
select throws_ok($$select public.mark_log_reviewed()$$, '42501', null, 'the operator cannot tick the deputy review');
select tests.as_user('52');
select lives_ok($$select public.mark_log_reviewed()$$, 'the deputy ticks the monthly review');
select lives_ok($$select public.mark_log_reviewed()$$, 'ticking twice in a month is harmless');
select ok((select reviewed_this_month from public.log_review_status()), 'status shows reviewed');
reset role;
select is((select count(*)::int from public.log_reviews), 1, 'one tick per month');
select is((select count(*)::int from public.audit_log where action = 'log_reviewed'), 1, 'the tick is logged once');

-- council appointment: consent, aal2, term dates, ending soon
select tests.as_user('51');
select throws_ok($$select public.appoint_council(tests.u('32'), current_date, current_date + 180)$$, '42501', null, 'no council consent from the parent: refused');
select throws_ok($$select public.appoint_council(tests.u('31'), current_date + 10, current_date)$$, '22023', null, 'term end before start: refused');
select tests.as_user('31');
select throws_ok($$select public.appoint_council(tests.u('31'), current_date, current_date + 180)$$, '42501', null, 'a student cannot appoint');
select tests.as_user('51', 'aal1');
select throws_ok($$select public.appoint_council(tests.u('31'), current_date, current_date + 180)$$, '42501', null, 'operator without the authenticator cannot');
select tests.as_user('51');
select lives_ok($$select public.appoint_council(tests.u('31'), current_date, current_date + 20)$$, 'appointed with consent and term dates');
select is((select role::text from public.profiles where id = tests.u('31')), 'council', 'the role changed');
select is((select count(*)::int from public.council_terms_ending(30)), 1, 'term ending within 30 days is listed');
select is((select count(*)::int from public.council_terms_ending(10)), 0, 'not listed when further away');
select lives_ok($$select public.remove_council(tests.u('31'))$$, 'removal at any time');
select is((select role::text from public.profiles where id = tests.u('31')), 'student', 'back to student');
reset role;
select is((select count(*)::int from public.council_terms where user_id = tests.u('31')), 0, 'the term row is gone');

select * from finish();
rollback;
