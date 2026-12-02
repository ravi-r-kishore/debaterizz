begin;
select plan(5);

select has_function('public', 'public_totals', 'public_totals exists');
set local role anon;
select lives_ok($$select * from public.public_totals()$$, 'anon can read totals');
select lives_ok($$insert into public.contact_messages (name, reply_to, message) values ('A', 'a@example.test', 'hi')$$, 'anon can send a message');
reset role;
insert into public.contact_messages (name, reply_to, message)
  select 'Fake', 'fake@example.test', 'fill' from generate_series(1, 19);
set local role anon;
select throws_ok($$insert into public.contact_messages (name, reply_to, message) values ('B', 'b@example.test', 'again')$$,
  'P0001', 'contact_rate_limited', 'the 21st message in an hour is refused');
select throws_ok($$select * from public.contact_messages$$, '42501', null, 'anon cannot read messages');

select * from finish();
rollback;
