-- T-047 pgTAP: profile photos. No consent, no upload. An unapproved photo is invisible to others.
-- Fake data only.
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
delete from public.consents;
delete from public.families;
delete from public.profiles;
delete from auth.users;

-- d1 council, e1 student with photo consent, e2 student without, e3 other student, b1 parent of e1, b2 parent of e2
insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at)
select tests.u(x), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', x || '@example.invalid', now()
from unnest(array['d1','e1','e2','e3','b1','b2']) as x;
insert into public.profiles (id, role, status, display_name, grade) values
  (tests.u('d1'), 'council', 'active', 'Council One', 11),
  (tests.u('e1'), 'student', 'active', 'Student One', 9),
  (tests.u('e2'), 'student', 'active', 'Student Two', 9),
  (tests.u('e3'), 'student', 'active', 'Student Three', 9),
  (tests.u('b1'), 'parent', 'active', 'Parent One', null),
  (tests.u('b2'), 'parent', 'active', 'Parent Two', null);
insert into public.families (parent_id, child_id, consent_version, consent_scope, consented_at) values
  (tests.u('b1'), tests.u('e1'), 'v0', '{"photo": true, "chat": false, "leaderboard": false}', now()),
  (tests.u('b2'), tests.u('e2'), 'v0', '{"photo": false, "chat": false, "leaderboard": false}', now());

-- upload rules
select tests.as_user('e2');
select throws_ok(format($$select public.set_my_photo(%L)$$, tests.u('e2') || '/a.webp'), '42501', null, 'no consent: upload blocked');
select tests.as_user('e1');
select throws_ok($$select public.set_my_photo('../etc/passwd')$$, '22023', null, 'a path outside the own folder is refused');
select throws_ok(format($$select public.set_my_photo(%L)$$, tests.u('e3') || '/a.webp'), '22023', null, 'another person''s folder is refused');
select throws_ok(format($$select public.set_my_photo(%L)$$, tests.u('e1') || '/a.gif'), '22023', null, 'only JPEG or WebP');
select ok(not has_column_privilege('authenticated', 'public.profiles', 'photo_url', 'UPDATE'), 'photo_url cannot be updated directly');
select ok(not has_column_privilege('authenticated', 'public.profiles', 'photo_url', 'SELECT'), 'photo_url cannot be read directly');
select lives_ok(format($$select public.set_my_photo(%L)$$, tests.u('e1') || '/a.webp'), 'with consent the upload is recorded');
select is((select photo_approved from public.profiles where id = tests.u('e1')), false, 'a new photo starts unapproved');
select is(public.get_photo_path(tests.u('e1')), tests.u('e1') || '/a.webp', 'the owner sees their own pending photo');

-- visibility of an unapproved photo
select tests.as_user('e3');
select is(public.get_photo_path(tests.u('e1')), null, 'another student does not see an unapproved photo');
select tests.as_user('b1');
select is(public.get_photo_path(tests.u('e1')), tests.u('e1') || '/a.webp', 'the parent sees it');
select tests.as_user('b2');
select is(public.get_photo_path(tests.u('e1')), null, 'another parent does not');
select tests.as_user('d1');
select is(public.get_photo_path(tests.u('e1')), tests.u('e1') || '/a.webp', 'council sees it to review it');

-- approval
select tests.as_user('e1');
select lives_ok(format($$select public.submit_for_review('photo', %L)$$, tests.u('e1')), 'photo goes to the queue');
select tests.as_user('d1');
select lives_ok(format($$select public.review_decide(%L, 'approve', null)$$,
  (select id from public.review_items where item_id = tests.u('e1') and item_type = 'photo')), 'council approves');
select tests.as_user('e3');
select is(public.get_photo_path(tests.u('e1')), tests.u('e1') || '/a.webp', 'an approved photo shows to others');
select tests.as_user('e3');
select is(public.get_photo_path(tests.u('e3')), null, 'no photo means null (built-in avatar)');

-- the parent turns photos off: the photo hides at once
reset role;
update public.families set consent_scope = '{"photo": false, "chat": false, "leaderboard": false}' where child_id = tests.u('e1');
select tests.as_user('e3');
select is(public.get_photo_path(tests.u('e1')), null, 'withdrawn consent hides an approved photo');
select tests.as_user('e1');
select is(public.get_photo_path(tests.u('e1')), null, 'and the child cannot see it either');
select throws_ok(format($$select public.set_my_photo(%L)$$, tests.u('e1') || '/b.webp'), '42501', null, 'and cannot upload again');

-- a replacement drops approval
reset role;
update public.families set consent_scope = '{"photo": true, "chat": false, "leaderboard": false}' where child_id = tests.u('e1');
select tests.as_user('e1');
select lives_ok(format($$select public.set_my_photo(%L)$$, tests.u('e1') || '/c.jpg'), 'replace the photo');
select is((select photo_approved from public.profiles where id = tests.u('e1')), false, 'a replacement needs approval again');
select tests.as_user('e3');
select is(public.get_photo_path(tests.u('e1')), null, 'others see no photo until approved again');

-- removing
select tests.as_user('e1');
select lives_ok($$select public.remove_my_photo()$$, 'the child can remove their photo');
select is(public.get_photo_path(tests.u('e1')), null, 'photo is gone');

-- not in leaderboards or chat: those read models carry no photo column
reset role;
select ok(not exists (select 1 from information_schema.columns
  where table_schema = 'public' and column_name in ('photo_url', 'photo_path') and table_name <> 'profiles'),
  'no other table or view carries a photo column');

select * from finish();
rollback;
