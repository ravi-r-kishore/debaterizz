# HUMAN-TODO: things only a person can do

Claude Code can't (and shouldn't) create accounts, hold keys, or write legal text. Tick these off as you go and write the date. Keep keys in `.env.local` (never committed) and in a password manager held by the Adult Operator.

**H-1 follow-up (from T-004):** after creating the repo, add repository secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`, create the Cloudflare Pages project `debaterizz`, and require the `check` workflow in branch protection. Until the secrets exist, the deploy workflow runs the check and skips the deploy step. The workflows have not run on GitHub yet; they are only tested as text.

Who: **Op** = Adult Operator (a parent), **Dev** = Ravi or another adult engineer, **Council** = student editors.

| ID | Item | Who | Needed by | Unblocks |
|---|---|---|---|---|
| H-1 | Create the GitHub repository (public, owned by the operator or a small organisation). Turn on branch protection for `main` and require the check to pass. Do the first `git push` yourself. | Op / Dev | Before CI | T-004, T-121 |
| H-2 | Create a free Cloudflare account. Create a Pages project connected to the repo, build command `npm run build`, output `dist`. Set it to deploy only from `main` (free plan has 500 builds a month). | Op | Before first deploy | T-121 |
| H-3 | Create a free Supabase organisation and **two** projects: `debaterizz-dev` and `debaterizz-prod`. Pick the **Mumbai (ap-south-1)** region if offered. Put the project URL and anon key in `.env.local`. Keep the service-role key out of the repo entirely (only in Supabase function secrets, set by you). | Op / Dev | Before T-020, T-067 | T-020, T-067 |
| H-4 | Install Docker Desktop (needs virtualisation on in the BIOS; WSL2 on Windows) so the local database runs. If that is impractical, say so in `PROGRESS.md` and use `debaterizz-dev` instead. | Dev | Before T-005 | T-005 |
| H-5 | **Email sender.** Create a dedicated Gmail account for the portal (for example one named after the project), turn on 2-Step Verification, create an app password, and enter it in Supabase, Authentication, SMTP Settings (host `smtp.gmail.com`, port 587). Raise the email rate limit in Authentication, Rate Limits to about 100 an hour. Run **spike S1**: send 10 test emails to Gmail, Outlook and a school address, and note whether any land in spam. Later, with a domain, switch to Brevo (SPF and DKIM set). | Op | Before email path is used | T-020, T-054 |
| H-6 | (Optional but recommended) Create a Google OAuth client for parent sign-in. In Google Cloud, set the app to external, request only the basic profile and email scopes, add the Supabase callback URL, and put the client ID and secret into Supabase, Authentication, Providers. | Op / Dev | Before T-020 live test | T-020 |
| H-7 | Create Cloudflare Turnstile keys (free) for the login captcha. Site key in `.env.local`, secret key in Supabase function secrets. **Secret name in Supabase: `TURNSTILE_SECRET_KEY`. Done 2026-12-03 (dev project).** | Dev | Before T-023 live test | T-023 |
| H-8 | **Legal and policy text.** Write and approve the Code of Conduct, Privacy notice (listing what is counted for Insights), Terms, and the consent wording for each purpose, with the council. A lawyer reviews the consent flow before any family outside a closed invite-only pilot. Put the final text in `docs/legal/` and remove the DRAFT banners. | Op / Council / lawyer | Before first real family | T-031, T-024 |
| H-9 | **Backups.** Decide where the operator keeps the weekly encrypted export (two places, one offline). Set the keep-alive job (Cloudflare scheduled Worker or GitHub Action; note GitHub pauses scheduled jobs after 60 days with no repository activity). Do a real restore test once. | Op | Before first real family | T-120 |
| H-10 | Name the Adult Operator and a deputy adult in writing. Both get access to the password manager. | Family | Now | Everything legal |
| H-11 | **Domain decision.** Not needed to start. Buy one (about ₹800 to ₹1,000 a year) before moving email to Brevo or opening beyond the pilot. | Op | Later | Better email, Phase 2 |
| H-12 | Tell the school's debate coordinator and get a short written OK. Don't use the school's name or logo without permission. | Kashvi / Op | Before launch | Launch |
| H-13 | Form the council: at least 3 senior students plus a backup approver. Recruit volunteer mentors and judges. Hold a short training on the review queue, moderation and the report process. | Kashvi | Before launch | Launch |
| H-14 | **Security review.** An adult engineer reads every file listed in `docs/HUMAN-REVIEW.md`, runs the permission tests, and tries to break access rules by hand, before any real child's data is added. | Dev | Before first real family | Launch |
| H-15 | Go through the CONFIRM list in PRD section 17 and the sheet rows 94 to 125 note check. Record answers in `docs/DECISIONS.md`. | Kashvi | Before M4 | M4 onward |
| H-16 | Run spike **S2** (Meet): on a phone and a laptop, run a 36-minute test with 3 people. Check join, muting, admit-only, and the 55-minute warning. | Council | Before first live debate | T-053, T-062 |
| H-17 | Two dry-run debates with the council, using the live page, before inviting families. | Council | Before launch | Launch |
| H-18 | **Break-glass kit.** Shared password-manager vault for the Operator and Deputy only. Recovery codes printed and sealed, each held by the other adult. Name the school's safeguarding contact and agree they will be the third contact for urgent cases. Write the escalation chain on one page. | Op and Deputy | Before first real family | T-026a, T-093d |
| H-19 | **Lawyer questions.** Data-request deadlines, what proof of consent may be kept after erasure, POCSO reporting steps, breach notification to the Data Protection Board, and retention periods (30 days removed accounts, 90 days takedown copies, 12 months audit log). | Op | Before first real family | T-093c, T-093d |

## Notes
- Closed pilot first: invite-only, parents known to the council. Open to more families only after H-8 and the lawyer's advice on parent verification (see `docs/FEASIBILITY.md` section 5).
- If an item changes (for example Gmail is blocked), record what you did in `docs/DECISIONS.md`.

- Allow Docker for autobuild sessions (or run npm run db:start yourself) so T-013/T-014 pgTAP can run. See PROGRESS.md notes 2026-12-02.

- Live check for T-022/T-023 (needs Deno via the Supabase CLI): run `npx supabase functions serve` locally, create a child with a fake parent token, log in as the child, and confirm Auth accepts the `.invalid` address (see docs/spikes/S3.md). Then deploy both functions (human step) with secrets ALLOWED_ORIGIN and TURNSTILE_SECRET_KEY.

## From T-142d (JavaScript budget)
- DONE 2026-12-04: budget raised to 256 KB (DECISIONS R4). T-142d wiring and T-143 are open again.

## From T-026a (first-admin bootstrap)
- Before the first real family: an adult runs `SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node tools/bootstrap-admin.mjs` once against the live project, using two admin emails (not parent accounts). Print the recovery codes, seal them, give each envelope to the other adult (H-18). Then each adult enrols an authenticator app. Not run by the build.
- Console screens for the "no Deputy" banner (`admin_needs_deputy()`) and the hand-over buttons (`add_admin_seat`, `remove_admin_seat`) come with the operator console tasks (T-093 onward). The database side is done. Using a recovery code to log in is not built yet (needs a server function).

## From T-026d (recovery-code sign-in)
- Deploy the `use-recovery-code` Edge Function to the live project (it needs the standard SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and ALLOWED_ORIGIN). Not served here (no Deno). Then test once with a throwaway admin: lose the authenticator, use a code on /verify-authenticator, enrol a new one.
- Decide: a recovery code plus the account password resets the authenticator (no aal2 is granted by the code itself). If you want the other adult to approve every reset instead, say so and a follow-up task will add that.

## From T-046a (council access)
- Authenticator-app enrolment for council members (Supabase MFA TOTP) and the 10 recovery codes screen are not built yet; the database already refuses council actions without aal2. Before the council starts (H-13): enrol each member in a live project, and add the "council service" tick to the parent consent screen wording once H-8 legal text is done.
- The Operator sets the council flag by calling set_council_member from the console (screen comes with T-093); until then it is a SQL call by the Operator.
- Council scheduled jobs (T-046c to T-046e): once the live project exists, call flag_stale_hides() daily (7-day reminder for hides and mutes) and send weekly_council_summary() to the Operator by email each week (service role; needs H-5). Both are in-database and tested; nothing schedules or sends them yet.
- Overdue-item escalation (T-046b): the database writes in-app notices; nothing yet calls flag_overdue_reviews on a schedule, and the email to the Operator and Deputy waits for H-5. Add a daily scheduled call (service role) when the live project exists, and a notices screen for the Operator (T-093).
- Weekly mail (T-054, needs H-5): deploy `send-weekly-invite`. Set its secrets: SCHEDULER_SECRET (16 or more random characters), SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM; optional MAIL_DAILY_LIMIT (default 400), MAIL_BATCH_SIZE (default 50), SITE_URL. Without SMTP_PASS it only logs. Schedule a POST with the header x-scheduler-secret (for example hourly on the invite day). The unsubscribe link points to SITE_URL/settings/email; that screen does not exist yet (the database functions unsubscribe_weekly_invite and resubscribe_weekly_invite are ready).
- Admin invite and reset links (T-026b): set SITE_URL when running tools/bootstrap-admin.mjs so the invite lands on SITE_URL/set-password, and add SITE_URL/set-password to the Redirect URLs allow-list in the Supabase Auth settings.
- Authenticator pages (T-026c): in the live Supabase project turn on MFA (TOTP enrol and verify) under Auth settings, then try enrol and verify once with the first admin. Decide how a lost authenticator is recovered (T-026d) before relying on it.
- Scheduler (T-152): add GitHub repo secrets `SCHEDULER_SECRET` (same value as the function secret) and `SUPABASE_FUNCTIONS_URL` (`https://<ref>.supabase.co/functions/v1`). Then run the `schedule` workflow once by hand. Also decide the JS budget (see PROGRESS.md, T-163 note): the T-163 Home restyle sits uncommitted in the working tree, 338 bytes over.
- Nightly job (T-082, needs H-5): deploy the `nightly-job` Edge Function and schedule one POST a day (for example 01:00 IST) with the header x-scheduler-secret (same SCHEDULER_SECRET as send-weekly-invite). Safe to run twice. It re-applies missed XP and badge awards and refreshes streak snapshots.
- Shared timer (T-061): once a real project exists, check in two real browsers that the private channel debate:<id>:timer delivers to rostered users and that a browser cannot send on it (the realtime policies are only pgTAP-tested locally).
- POI limits (T-063): poi.min_gap_seconds and poi.max_per_debate are settings with my default guesses (20 and 10). The council should confirm them (PRD 3.5 CONFIRM).
- Parent delete (T-090, needs H-5): the nightly-job function also removes profile photo files queued by parent_delete_child. Until it is deployed and scheduled, deleted children's photo files stay in the private bucket. Check the bucket is empty after a real delete test.
- Retention (T-092, needs H-5): nightly-job now calls retention_run. The warning mail list is in the database (retention_mail_pending: the parent for a child, the person for a mentor, with the delete date, no names). Nothing sends it yet: add it to the mail function once H-5 exists, then call retention_mail_done. Also wire profiles.last_active_at to sign-in (touch_active() from the app, and child-login); until then accounts look inactive from their creation date. Confirm 90 days, 12 months and 30 days with the lawyer (settings retention.chat_days, retention.inactive_months, retention.warning_days).
- Operator Today (T-093a): once the live project exists, the backup script and the weekly keep-alive must call record_heartbeat('backup') and record_heartbeat('keepalive') with the service role (H-9). Until then the health strip shows both red ("Never"), which is correct. Send weekly_operator_summary() by email every Monday morning IST (needs H-5; nothing schedules or sends it yet). Realtime messages, builds this month and data requests show "Not tracked yet": realtime and builds need a manual or scheduled count; data requests arrive with T-093c.
- Operator accounts (T-093b, needs H-5): staff_mail_queue holds notices by template and recipient (locked, unlocked, removed, deleted, restored, email change). Nothing sends them yet; the sender must read the queue with the service role, write the template text (plain, no shaming) and mark sent_at. For email_change_notice the mail goes to the OLD address still on file. An approved change_parent_email request stops at "approved": a service-role step must change the address in Auth after the second adult approves (not built; needs a live project). Locked accounts: check that the login function refuses status suspended (T-021 login path) before the first real family. Removal days come from the setting removal.days (default 30, lawyer check H-19).
- Data requests (T-093c, needs H-5 and H-19): the Contact page "Privacy request" choice, the published email address and the dashboard still need to land in the log through request_open (done by the Operator by hand until the intake is wired). The request mail templates (request_acknowledged, data_corrected, consent_withdrawn, account_deleted) are queue entries only; write the text and send with the service role. Ask the lawyer about: the 30-day due date (setting requests.due_days), the 2-day acknowledgement target, what the tombstone may hold, and 30-day backup ageing (the parent must be told). If an account is restored after consent was withdrawn, the parent must give consent again before the child is let back in: the restore keeps the consent withdrawn.
- Serious concerns (T-093d, needs H-5, H-18, H-19): the queued urgent_alert emails to the Operator and Deputy are queue rows only; sending needs H-5. Fill the contact sheet (school safeguarding contact, local police, district child protection, lawyer, grievance) through contact_sheet_set; only Childline 1098 is pre-filled. docs/runbooks/DATA-BREACH.md is a draft: the lawyer must check the notices and the Board deadline. With maintenance on, pages must show "back soon" from maintenance_on() (screen work); a person must test that the live Supabase refuses sign-in for non-seat users during maintenance.
- Takedowns and outside complaints (T-093e, needs H-19): ask the lawyer about the 90-day copy period (setting takedown.days) and whether the copy may be kept at all. The "Report a problem with content" form on the Contact page must call submit_outside_complaint (screen work); until then complaints only arrive through the Operator's by-hand entry. Photos and recaps cannot be taken down here yet.
- Security headers (T-110, needs H-3): after the first deploy to Cloudflare Pages, open the preview with the browser console open, sign in with a fake account and click through the main pages; any "Refused to ..." CSP message must be fixed in public/_headers (never by adding unsafe-inline). Then replace https://*.supabase.co and wss://*.supabase.co with the real project host. Run `npm run audit:high` before each release.
- Insights (T-100, needs H-5): metrics_run is called by nightly-job once it is deployed and scheduled. The Monday summary email to the Operator is not sent yet (weekly_operator_summary holds the counts; sending needs H-5). The privacy notice (H-8) must list what is counted (metric names in src/features/insights/strings.ts). Not counted yet: invite funnel, consent pending over 7 days, seats filled, no-shows, call-warning debates, poll shift, rating averages, median times, platform health, the monthly Lighthouse run.
- Settings and legal text (T-093f, needs H-8 and H-19): the four legal documents are empty until a person drafts them with legal_draft_save and a second adult publishes. Legal pages must read legal_current and stay marked DRAFT until then. The 14-day grace (consent.grace_days) is a CONFIRM item for the lawyer. The consent_review and account_locked mails are queue rows only (H-5). The parent "Please review" page must call reconsent_pending and then save_consent again; a person must test the flow on the live project.

## From T-120 (backup and keep-alive, needs H-9)
- Restore test not run here (Docker commands were not allowed in the session). Follow docs/runbooks/restore.md on a fresh local database and note the result in PROGRESS.md before the first real family.
- keepalive.yml now runs daily using the VITE_SUPABASE_* repository variables (secrets SUPABASE_URL and SUPABASE_ANON_KEY override them); choose and store BACKUP_PASSPHRASE in the password manager; then run the weekly backup and call record_heartbeat for backup and keepalive (the Today screen needs them).
- Photo files in Storage are not in the backup file; decide how they are saved.

## From T-163 (JS budget)
- DONE 2026-12-04: budget raised to 256 KB (DECISIONS R4). T-163 can now be checked and committed by autobuild.

## From T-176 (Google sign-up return)
- In Supabase Auth, URL configuration: make sure `https://debaterizz.pages.dev/signup` (and later the production domain's `/signup`) is on the Redirect URLs allow-list, because the Google button uses `redirectTo` = `<site>/signup`. Without it, Supabase sends people to the Site URL instead. Not checked from here (no live access).

## From T-177 (test-only authenticator switch)
- Before launch: make sure the settings row `test_mfa_bypass` is absent or false, and delete the sample accounts (`supabase/dev/remove-test-data.sql`). Migration 74 is not live yet; a human runs `supabase db push --remote`. `npm run db:test` for test_mfa_bypass.test.sql was not run in the autobuild session (no Docker access).

## From T-180 (Edge Function CORS)
- Set the Supabase function secret `ALLOWED_ORIGIN` on the dev project to `https://debaterizz.pages.dev,http://localhost:5173` (comma list; no spaces needed). With no match the functions now send no allow-origin header, so the browser blocks the call: the secret must be set.
- Redeploy all four browser-called functions to dev: `child-login`, `create-child`, `reset-child-password`, `use-recovery-code` (the last for the first time). Then run the live student login check.

## From T-181 (student login captcha)
- Put the Turnstile site key in the Cloudflare Pages build settings as `VITE_TURNSTILE_SITE_KEY`, then redeploy. Without it, a student who is asked for a check sees "Please wait 15 minutes and try again." instead of a box.

## From T-184 (UX review fixes)
- Done 2026-12-05: migrations 72 to 76 pushed to dev, and `npm run db:test` passes (61 files, 1888 checks).


## From the 2026-12-17 redesign feedback (open registration, Grades 5 to 12, Microsoft sign-in)
- Push migration 77 (`open_registration`): `npx supabase db push --remote`. Then run `npm run db:test` (new file `supabase/tests/open_registration.test.sql`).
- Redeploy `create-child` to dev so it accepts Grade 5: `npx supabase functions deploy create-child`.
- H-16, "Continue with Microsoft (Outlook)". This is free, but only a human can do it:
  1. Go to https://portal.azure.com and sign in with any Microsoft account. Open **Microsoft Entra ID > App registrations > New registration**.
  2. Name it `DebateRizz`. Under supported account types, pick **Accounts in any organizational directory and personal Microsoft accounts**, so Outlook.com, Hotmail and school Microsoft 365 all work.
  3. Add a redirect URI of type **Web**: `https://fjymrzfvllwiwiqpktsn.supabase.co/auth/v1/callback`. Click Register.
  4. Copy the **Application (client) ID** from the overview page.
  5. Go to **Certificates & secrets > New client secret**. Pick 24 months, and put the expiry date in the calendar. Copy the secret's **Value**, not its Secret ID.
  6. Recommended: in **Manifest**, back up the JSON first. Then set `optionalClaims` so that `idToken` holds `email` and `xms_edov`, and `accessToken` holds `xms_edov`. Each entry needs `"source": null, "essential": false, "additionalProperties": []`. Save.
  7. In Supabase, go to **Authentication > Sign In / Providers > Azure**. Turn it on, then paste the client ID and the secret value. Leave the Azure Tenant URL empty, which means `common`. Save.
  8. In Cloudflare Pages build variables, add `VITE_MICROSOFT_SIGNIN_ENABLED=true`, then redeploy. The button stays hidden until this is set.
  9. In Supabase, go to **Authentication > URL Configuration > Redirect URLs** and make sure `https://debaterizz.pages.dev/signup?as=parent` is allowed. Adding `https://debaterizz.pages.dev/**` covers it, and Google now returns to the same address.
  10. Test it: open `/signup?as=parent` and click Continue with Microsoft with an Outlook.com test account. You should come back to the parent form showing "Signed in as …".
- Push migration 78 (`twelve_badges`) as well. It retires Weekly Champion, adds the 12 badges and back-fills them from existing debates, dossiers, motions, ratings and XP. Then run `npm run db:test`: `badges.test.sql` was rewritten, and `nightly_job.test.sql` and `parent_dashboard.test.sql` were updated.
