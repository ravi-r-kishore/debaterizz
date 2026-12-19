# Backup and restore (draft until the restore test has been run, H-9)

## What is backed up
`tools/backup.mjs backup <dir>` runs `pg_dump` on the `public` and `auth` schemas and writes one file, `debaterizz-YYYY-MM-DD.sql.enc`, encrypted with AES-256-GCM. Without the passphrase the file is unreadable. Photo files in Storage are not in this file.

## Weekly backup (Operator or Deputy)
1. Get the database connection string from the Supabase dashboard (Project settings, Database). Do not paste it into chat or a file in the repo.
2. In a terminal: set `DATABASE_URL` and `BACKUP_PASSPHRASE` (16 or more characters, kept in the password manager, never in the repo).
3. Run `node tools/backup.mjs backup ./backups`. Keep the file somewhere private that is not the repo (`backups/` must not be committed).
4. Record it: call `record_heartbeat('backup')` with the service role, or use the Operator console once that button exists. The Today screen turns red after 8 days.

## Restore test (do this before the first real family, and every quarter)
1. Start a fresh local database: `npm run db:start`, then `npm run db:reset` (this loads the migrations).
2. Point `DATABASE_URL` at a second empty database, never the live one. Example: create one with `psql <local url> -c "create database restore_test"`.
3. Apply the migrations to it, then run `node tools/backup.mjs restore <file>`.
4. Check: row counts for `profiles`, `motions`, `debates` match the source. Sign in as a fake seed user.
5. Write the date and result in `PROGRESS.md` notes.

## If the live project is lost
1. Create a new Supabase project (H-3). Apply all migrations in order.
2. Restore the latest backup into it as above. Re-create the Edge Function secrets (H-5).
3. Change the keys, update the site's environment variables, and tell the Operator and Deputy.
4. Photos: ask each parent to upload again if the Storage bucket was lost.
5. Data lost since the last backup is lost. Tell affected families plainly.

## Keep-alive
`.github/workflows/keepalive.yml` calls `public_totals` once a day with the public key, so a free project is not paused (Supabase pauses after 7 quiet days). It uses repository secrets `SUPABASE_URL` and `SUPABASE_ANON_KEY` if set, otherwise the `VITE_SUPABASE_*` variables from `deploy.yml`. A run with neither fails (red) on purpose.
