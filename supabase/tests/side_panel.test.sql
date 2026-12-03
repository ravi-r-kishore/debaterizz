-- T-064 pgTAP: chat and source links in the side panel. Rules sit in triggers so every write path
-- obeys them: slow mode, per-minute cap, length cap, word filter, mute, https-only links, blocked
-- domains. Moderators delete and mute through functions. Fake data only.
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
delete from public.families;
delete from public.profiles;
delete from auth.users;
delete from public.word_filter;
delete from public.blocked_domains;
delete from public.settings where key like 'chat.%';

-- 11 moderator; 21 and 22 chatting students; 23 student with chat consent off; 13 outsider; d1 council
insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at)
select tests.u(x), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', x || '@example.invalid', now()
from unnest(array['d1','11','21','22','23','13','b9']) as x;
insert into public.profiles (id, role, status, display_name, grade)
select tests.u(x), 'student', 'active', 'Student ' || x, 9 from unnest(array['11','21','22','23','13']) as x;
insert into public.profiles (id, role, status, display_name, grade) values (tests.u('d1'), 'council', 'active', 'Council One', 11);
insert into public.profiles (id, role, status, display_name) values (tests.u('b9'), 'parent', 'active', 'Parent Nine');
insert into public.families (parent_id, child_id, consent_scope)
select tests.u('b9'), tests.u(x), '{"photo": false, "chat": true, "leaderboard": false}'
from unnest(array['11','21','22']) as x;
insert into public.motions (id, text, status) values (tests.u('a1'), 'This house approves fake motions', 'approved');
insert into public.debates (id, motion_id, starts_at, status) values (tests.u('b1'), tests.u('a1'), now(), 'live');
insert into public.debate_roles (debate_id, user_id, role, side, position) values
  (tests.u('b1'), tests.u('11'), 'moderator', null, null),
  (tests.u('b1'), tests.u('21'), 'audience', null, null),
  (tests.u('b1'), tests.u('22'), 'audience', null, null),
  (tests.u('b1'), tests.u('23'), 'audience', null, null);
insert into public.word_filter (word) values ('badword');
insert into public.blocked_domains (domain) values ('evil.example');

-- sending
select tests.as_user('21');
select is(public.chat_send(tests.u('b1'), '  hello everyone  ')->>'text', 'hello everyone', 'a message is saved trimmed');
select throws_ok(format($$select public.chat_send(%L, 'again too fast')$$, tests.u('b1')), 'P0001', null, 'slow mode stops a second message at once');
reset role;
update public.chat_messages set at = at - interval '1 minute';
select tests.as_user('21');
select throws_ok(format($$select public.chat_send(%L, 'this has a BadWord, sorry')$$, tests.u('b1')), 'P0001', null, 'the word filter refuses a listed word in any case');
select throws_ok(format($$select public.chat_send(%L, %L)$$, tests.u('b1'), repeat('x', 301)), '23514', null, 'over the length cap is refused');
select throws_ok(format($$select public.chat_send(%L, '   ')$$, tests.u('b1')), '23514', null, 'empty is refused');
select lives_ok(format($$select public.chat_send(%L, 'badwords is fine as a different word')$$, tests.u('b1')), 'whole words only');

-- the same rules hold for a direct insert
reset role;
update public.chat_messages set at = at - interval '1 minute';
select tests.as_user('21');
select throws_ok(format($$insert into public.chat_messages (debate_id, user_id, text) values (%L, %L, 'badword')$$, tests.u('b1'), tests.u('21')), 'P0001', null, 'direct insert is filtered too');

-- per-minute cap
reset role;
insert into public.settings (key, value) values ('chat.slow_mode_seconds', '0'), ('chat.max_per_minute', '3');
delete from public.chat_messages;
select tests.as_user('22');
select lives_ok(format($$select public.chat_send(%L, 'one')$$, tests.u('b1')), 'first');
select lives_ok(format($$select public.chat_send(%L, 'two')$$, tests.u('b1')), 'second');
select lives_ok(format($$select public.chat_send(%L, 'three')$$, tests.u('b1')), 'third');
select throws_ok(format($$select public.chat_send(%L, 'four')$$, tests.u('b1')), 'P0001', null, 'the fourth in a minute is refused');

-- who may chat
select tests.as_user('23');
select throws_ok(format($$select public.chat_send(%L, 'hi')$$, tests.u('b1')), '42501', null, 'no parent chat consent, no chat');
select throws_ok(format($$select public.chat_list(%L)$$, tests.u('b1')), '42501', null, 'and no reading');
select tests.as_user('13');
select throws_ok(format($$select public.chat_send(%L, 'hi')$$, tests.u('b1')), '42501', null, 'an outsider cannot chat');
reset role;
set local role anon;
select throws_ok(format($$select public.chat_send(%L, 'hi')$$, tests.u('b1')), '42501', null, 'anon cannot chat');
reset role;
update public.debates set status = 'finished' where id = tests.u('b1');
select tests.as_user('21');
select throws_ok(format($$select public.chat_send(%L, 'late')$$, tests.u('b1')), 'P0001', null, 'chat is closed once the debate is not live');
reset role;
update public.debates set status = 'live' where id = tests.u('b1');

-- delete: moderator or acting council only; the reader stops seeing it
select tests.as_user('21');
select throws_ok(format($$select public.chat_delete(%L)$$, (select id from public.chat_messages where text = 'one')), '42501', null, 'a student cannot delete');
select tests.as_user('11');
select lives_ok(format($$select public.chat_delete(%L)$$, (select id from public.chat_messages where text = 'one')), 'the moderator deletes');
select tests.as_user('22');
select is((select jsonb_array_length(public.chat_list(tests.u('b1')))), 2, 'the deleted message is gone from the list');
select tests.as_user('d1');
select lives_ok(format($$select public.chat_delete(%L)$$, (select id from public.chat_messages where text = 'two')), 'acting council deletes');

-- mute
select tests.as_user('21');
select throws_ok(format($$select public.chat_mute(%L, %L, 30)$$, tests.u('b1'), tests.u('22')), '42501', null, 'a student cannot mute');
select tests.as_user('11');
select throws_ok(format($$select public.chat_mute(%L, %L, 2000)$$, tests.u('b1'), tests.u('22')), '22023', null, 'a mute is 24 hours at most');
select throws_ok(format($$select public.chat_mute(%L, %L, 30)$$, tests.u('b1'), tests.u('d1')), '42501', null, 'staff cannot be muted this way');
select lives_ok(format($$select public.chat_mute(%L, %L, 30)$$, tests.u('b1'), tests.u('22')), 'the moderator mutes');
select tests.as_user('22');
select throws_ok(format($$select public.chat_send(%L, 'muted now')$$, tests.u('b1')), '42501', null, 'a muted user cannot post');

-- links
select tests.as_user('21');
select is(public.link_add(tests.u('b1'), 'A source', 'https://example.org/a?b=1')->>'url', 'https://example.org/a?b=1', 'an https link is saved');
select throws_ok(format($$select public.link_add(%L, 'x', 'http://example.org')$$, tests.u('b1')), '23514', null, 'http is refused');
select throws_ok(format($$select public.link_add(%L, 'x', 'javascript:alert(1)')$$, tests.u('b1')), '23514', null, 'javascript: is refused');
select throws_ok(format($$select public.link_add(%L, 'x', 'https://user:pw@example.org/')$$, tests.u('b1')), '23514', null, 'credentials in a link are refused');
select throws_ok(format($$select public.link_add(%L, 'x', 'https://evil.example/p')$$, tests.u('b1')), '23514', null, 'a blocked domain is refused');
select throws_ok(format($$select public.link_add(%L, 'x', 'https://sub.evil.example/p')$$, tests.u('b1')), '23514', null, 'and its subdomains');
select throws_ok(format($$select public.link_add(%L, 'x', 'https://example.org/a b')$$, tests.u('b1')), '23514', null, 'spaces refused');
select throws_ok(format($$insert into public.links (debate_id, user_id, title, url) values (%L, %L, 'x', 'http://example.org')$$, tests.u('b1'), tests.u('21')), '23514', null, 'direct insert is checked too');
select is((select jsonb_array_length(public.link_list(tests.u('b1')))), 1, 'readers see the one good link');
select tests.as_user('11');
select lives_ok(format($$select public.link_remove(%L)$$, (select id from public.links limit 1)), 'the moderator removes a link');
select tests.as_user('22');
select is((select jsonb_array_length(public.link_list(tests.u('b1')))), 0, 'it is gone');

-- channel
select is(public.chat_topic_ok('debate:' || tests.u('b1') || ':chat'), true, 'a consenting member may listen');
select tests.as_user('23');
select is(public.chat_topic_ok('debate:' || tests.u('b1') || ':chat'), false, 'no consent, no listening');
reset role;
select is((select count(*)::int from pg_policies where schemaname = 'realtime' and tablename = 'messages'
  and cmd in ('INSERT', 'ALL', 'UPDATE', 'DELETE')), 0, 'still no client write policy on realtime.messages');
select is((select count(*)::int from pg_policies where schemaname = 'realtime' and tablename = 'messages' and policyname = 'chat_listen'), 1, 'listen policy exists');

select * from finish();
rollback;
