# Database: migrations, policies and server functions

The database is Postgres, run by Supabase. It holds the data **and** most of the rules. This page explains how the SQL in `supabase/` is organised and the patterns it uses, so you can read any migration and write a new one safely.

## The files

| Path | What |
|---|---|
| `supabase/migrations/2026010100NNNN_name.sql` | The database, built up in order. File 10 creates the core tables; numbers only go up |
| `supabase/tests/*.test.sql` | pgTAP tests: who can and cannot do what (`npm run db:test`) |
| `supabase/seed.sql` | Fake people and content for local development. Never loaded on the live project |
| `supabase/config.toml` | Local Supabase settings (ports, login rules, session length) |

`npm run db:reset` throws away your local database and replays every migration, then the seed. That is how you test a new migration.

## Reading a migration

Every migration starts with a comment block that says which task it belongs to (`T-0xx`), which PRD or console section it implements, and a list of the functions it adds. **Read that block first.** Then you will usually find, in this order:

1. `create table` / `alter table` with `check (...)` limits on every text column,
2. `alter table ... enable row level security`,
3. `revoke` and `grant` lines (which columns the browser may touch),
4. `create policy` lines (which rows),
5. `create function` lines (the server functions),
6. `revoke all on function ... from public, anon` and `grant execute ... to authenticated`.

**Never edit an old migration.** It may already be applied to the live project. To change something, add a new migration with the next number, using `alter table`, `create or replace function` and so on.

## Pattern 1: default deny

```sql
create table public.example (...);
alter table public.example enable row level security;
-- no policy yet: nobody can read or write it from the browser
```

Then add only the access that is needed, and a test for each role.

## Pattern 2: row-level security policies

```sql
-- from migration 26: you can read a queue row if you wrote it, or you are on the council
create policy review_items_read on public.review_items for select to authenticated
  using (public.me_active() and (author_id = auth.uid() or public.is_council()));
```

- `auth.uid()` is the id of whoever is calling. It comes from their login token and cannot be faked.
- `using (...)` decides which existing rows they can see or change. `with check (...)` decides what new or changed rows are allowed.
- Policies call the helper functions (`is_council()`, `is_parent_of(child)` ...) listed in [`ROLES-AND-PERMISSIONS.md`](ROLES-AND-PERMISSIONS.md).

## Pattern 3: one server function per important action

Most changes are not made with direct `insert` or `update` from the browser. They go through a function:

```sql
create function public.review_decide(p_item uuid, p_decision text, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
begin
  -- 1. who is calling?
  if uid is null or not public.is_council() then
    raise exception 'only the council can decide' using errcode = '42501';
  end if;
  -- 2. is the input sensible?
  -- 3. make the change (one place, so the rule cannot be skipped)
  -- 4. audit it, with ids only
  insert into public.audit_log (actor, action, target) values (uid, 'review_approve', 'motion:' || ...);
end $$;
revoke all on function public.review_decide(uuid, text, text) from public, anon;
grant execute on function public.review_decide(uuid, text, text) to authenticated;
```

What each part means:

- **`security definer`** runs the function with the rights of its owner, not the caller. That lets it change rows the caller cannot change directly, which is why it must check the caller itself, first thing.
- **`set search_path = ''`** forces every name to be written in full (`public.profiles`). Without it, someone could create a look-alike table that the function would use by mistake.
- **`revoke ... from public, anon`** stops visitors calling it. `grant ... to authenticated` lets signed-in users call it (and the function then checks their role).
- **Error codes**: `42501` means "not allowed", `22023` "bad input", `P0001` "not now", `P0002` "not found". The browser turns these into friendly text.
- **Status words instead of errors.** Some functions return `'ok'`, `'invalid'`, `'locked'` and so on instead of raising. A raised error rolls back everything, including a "wrong guess" log row; returning a word keeps it (see `redeem_invite`, `register_parent`, `consume_recovery_code`).

The browser calls these with `getSupabase().rpc('review_decide', { p_item, p_decision, p_reason })`.

## Pattern 4: functions only the server may call

Some functions are for Edge Functions and scheduled jobs only, which use the **service role**:

```sql
revoke all on function public.create_child_records(...) from public, anon, authenticated;
grant execute on function public.create_child_records(...) to service_role;
```

Examples: `create_child_records`, `child_login_record_failure`, `nightly_run`, `retention_run`, `consume_recovery_code`.

## Pattern 5: the audit log

`audit_log` (migrations 12 and 15) records **who** did **what** to **which** `table:id`. It never stores names, email, message text or the content itself, so it holds no personal data. A trigger also logs every change a council member or operator makes to a moderated table. Nobody can update or delete audit rows.

## Pattern 6: settings, not fixed numbers

Anything the PRD marks **CONFIRM** (slow mode seconds, retention days, XP amounts, poll thresholds ...) is a row in `settings`, read with a default. The Operator changes them on `/operator/settings` within the ranges in `setting_catalog`, and every change goes to `settings_history` and the audit log. Do not hard-code such a number in SQL or TypeScript.

## Pattern 7: small numbers are hidden

Counts that could identify a person are hidden when they are small: poll percentages and average ratings appear only after 3 votes, and `metrics_daily` stores 0 with `small = true` for counts of 1 to 4.

## Writing a new migration (🔒 security-critical)

1. Name it with the next free number: `supabase/migrations/2026010100NNNN_my_change.sql`. Check the highest number on `main` **and** in open pull requests, because two migrations must never share a number.
2. Start with the comment block: task id, what it adds, the rules it enforces.
3. **Write the pgTAP test first** in `supabase/tests/my_change.test.sql`. Copy the setup from an existing test: it makes fake users and a `tests.as_user('x')` helper that pretends to be that user. Test that the right person can, and every other role cannot.
4. Run `npm run db:reset` then `npm run db:test`. Watch the new test fail, then write the migration until it passes.
5. Add the migration and test to `docs/HUMAN-REVIEW.md`.
6. If the browser needs a typed result, update the data file in the feature folder.
7. In your pull request, say that the migration needs a human to apply it to the live project. You never do that yourself.

## Useful local commands

```
npm run db:start                       start local Supabase (Docker)
npm run db:reset                       replay all migrations and the seed
npm run db:test                        run every pgTAP file
npx supabase test db supabase/tests/topics.test.sql   run one file
npx supabase stop                      stop local Supabase
```

Studio at http://127.0.0.1:54323 lets you look at tables and run SQL on your **local** database.
