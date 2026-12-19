# Deploy (draft: written from the repo, not yet followed on live services)

Everything here is done by a person (Operator or Dev). Automated sessions never run these steps. Order matters. Related items: H-1, H-2, H-3, H-5, H-7, H-9 in `HUMAN-TODO.md`.

> Status: each step below comes from files in this repo. Nobody has yet followed it against real Cloudflare and Supabase accounts. The first person to do so should fix any step that is wrong and then remove this note.

## 1. GitHub (H-1)
1. Create the repository. Do the first `git push` yourself.
2. Settings, Branches: protect `main`, require the `check` workflow to pass.
3. Settings, Secrets and variables, Actions, add:
   - `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` (used by `.github/workflows/deploy.yml`)
   - Optional: `SUPABASE_URL` and `SUPABASE_ANON_KEY` (used by `keepalive.yml`; the public key only). Without them the keep-alive uses the `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` variables that `deploy.yml` uses. Set them when the keep-alive must ping a different project from the live site.
4. Note: GitHub pauses scheduled workflows after 60 days with no repository activity. Re-enable `keepalive` if that happens.

## 2. Supabase (H-3)
1. Create two projects, `debaterizz-dev` and `debaterizz-prod`. Choose Mumbai (ap-south-1). **Region check:** open Project settings, General, and confirm the region reads Mumbai before adding any data. If it does not, delete the empty project and create it again.
2. Apply migrations to the project in order. Either paste each file from `supabase/migrations/` (sorted by name) into the SQL editor, or, from a trusted computer, run `npx supabase link` and `npx supabase db push` yourself. Never do the second from an automated session.
3. Do **not** load `supabase/seed.sql` into prod. It holds fake people.
4. Create the first admin accounts with `tools/bootstrap-admin.mjs` (see its header). It needs the service-role key in your terminal only.
5. Authentication, URL configuration:
   - Site URL: the live site address (the `*.pages.dev` address until a domain exists).
   - Redirect URLs: the same address, plus `http://localhost:5173` on the dev project only.
6. Authentication, Providers: email on with confirmation required. Google only after H-6.
7. Authentication, Multi-factor: TOTP on (council and admin actions need it).
8. Storage: confirm the photo bucket exists from the migrations and is private.

## 3. Email (H-5)
1. Create the portal's Gmail account, turn on 2-Step Verification, make an app password.
2. Supabase, Authentication, SMTP Settings: host `smtp.gmail.com`, port 587, the Gmail address and the app password.
3. Only then set `VITE_EMAIL_SIGNUP_ENABLED=true` in Cloudflare (step 5).
4. Send one test mail to an address you own. Do not test with a family's address.

## 4. Edge Functions and their secrets (H-3, H-5, H-7)
Functions: `child-login`, `create-child`, `reset-child-password`, `nightly-job`, `send-weekly-invite`.
Run these yourself from a trusted computer:
1. `npx supabase secrets set` for: `SITE_URL`, `ALLOWED_ORIGIN` (the live site address), `TURNSTILE_SECRET_KEY`, `SCHEDULER_SECRET` (16+ random characters), `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`. Optional: `MAIL_BATCH_SIZE`, `MAIL_DAILY_LIMIT`. The platform supplies `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` to functions itself.
2. `npx supabase functions deploy <name>` for each function.
3. Schedule one POST a day to `nightly-job` and one a day to `send-weekly-invite` with the header `x-scheduler-secret`. Use a free scheduler (Supabase cron or a GitHub Action with the secret stored as a repository secret).
4. The service-role key and the SMTP password never go in the repo, in Cloudflare, or in any `VITE_` variable.

## 5. Cloudflare Pages (H-2, H-7)
1. Create the Pages project `debaterizz` connected to the repo. Production branch `main`. Build command `npm run build`, output directory `dist`. Node 22.
2. Environment variables (production):
   - `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from the prod project (public by design)
   - `VITE_TURNSTILE_SITE_KEY`
   - `VITE_EMAIL_SIGNUP_ENABLED` (`false` until step 3 is done)
3. Cloudflare Pages serves `index.html` for unknown paths when there is no `404.html`, so the single-page routes work. Headers come from `public/_headers`.
4. Narrow the Supabase wildcard (`https://*.supabase.co`) in `public/_headers` to the real project host once it exists, and update the matching test in `tools/headers.test.mjs`.
5. After the first deploy open the site with the browser console open, sign in with a fake account and click through the main pages. Any "Refused to ..." message means the security headers need a fix.

## 5b. Scheduled jobs (T-152)
`.github/workflows/schedule.yml` POSTs every day at 01:00 IST to the `nightly-job` and `send-weekly-invite` functions, with the header `x-scheduler-secret`. A human adds two repository secrets in GitHub (Settings, Secrets and variables, Actions):
- `SCHEDULER_SECRET`: the same value as the function secret of that name.
- `SUPABASE_FUNCTIONS_URL`: for example `https://<project-ref>.supabase.co/functions/v1`.
Without both, the job skips quietly. Run it once by hand from the Actions tab (workflow_dispatch) and check the function logs. The secret is passed through the environment and is never printed.

## 6. After the first deploy
- Run the restore test (`docs/runbooks/restore.md`).
- Take the first backup and record the heartbeat.
- Work through `docs/HUMAN-REVIEW.md` (H-14) before any real family is added.
- Keep legal pages as drafts until H-8 is done.

## Rollback
Cloudflare Pages keeps earlier deployments: open the project, Deployments, choose the last good one and roll back. Database changes are not rolled back this way; restore from a backup and tell the Operator first.
