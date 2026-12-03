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
| H-7 | Create Cloudflare Turnstile keys (free) for the login captcha. Site key in `.env.local`, secret key in Supabase function secrets. | Dev | Before T-023 live test | T-023 |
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

## From T-026a (first-admin bootstrap)
- Before the first real family: an adult runs `SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node tools/bootstrap-admin.mjs` once against the live project, using two admin emails (not parent accounts). Print the recovery codes, seal them, give each envelope to the other adult (H-18). Then each adult enrols an authenticator app. Not run by the build.
- Console screens for the "no Deputy" banner (`admin_needs_deputy()`) and the hand-over buttons (`add_admin_seat`, `remove_admin_seat`) come with the operator console tasks (T-093 onward). The database side is done. Using a recovery code to log in is not built yet (needs a server function).

## From T-046a (council access)
- Authenticator-app enrolment for council members (Supabase MFA TOTP) and the 10 recovery codes screen are not built yet; the database already refuses council actions without aal2. Before the council starts (H-13): enrol each member in a live project, and add the "council service" tick to the parent consent screen wording once H-8 legal text is done.
- The Operator sets the council flag by calling set_council_member from the console (screen comes with T-093); until then it is a SQL call by the Operator.
- Council scheduled jobs (T-046c to T-046e): once the live project exists, call flag_stale_hides() daily (7-day reminder for hides and mutes) and send weekly_council_summary() to the Operator by email each week (service role; needs H-5). Both are in-database and tested; nothing schedules or sends them yet.
- Overdue-item escalation (T-046b): the database writes in-app notices; nothing yet calls flag_overdue_reviews on a schedule, and the email to the Operator and Deputy waits for H-5. Add a daily scheduled call (service role) when the live project exists, and a notices screen for the Operator (T-093).
- Weekly mail (T-054, needs H-5): deploy `send-weekly-invite`. Set its secrets: SCHEDULER_SECRET (16 or more random characters), SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM; optional MAIL_DAILY_LIMIT (default 400), MAIL_BATCH_SIZE (default 50), SITE_URL. Without SMTP_PASS it only logs. Schedule a POST with the header x-scheduler-secret (for example hourly on the invite day). The unsubscribe link points to SITE_URL/settings/email; that screen does not exist yet (the database functions unsubscribe_weekly_invite and resubscribe_weekly_invite are ready).
- Nightly job (T-082, needs H-5): deploy the `nightly-job` Edge Function and schedule one POST a day (for example 01:00 IST) with the header x-scheduler-secret (same SCHEDULER_SECRET as send-weekly-invite). Safe to run twice. It re-applies missed XP and badge awards and refreshes streak snapshots.
- Shared timer (T-061): once a real project exists, check in two real browsers that the private channel debate:<id>:timer delivers to rostered users and that a browser cannot send on it (the realtime policies are only pgTAP-tested locally).
- POI limits (T-063): poi.min_gap_seconds and poi.max_per_debate are settings with my default guesses (20 and 10). The council should confirm them (PRD 3.5 CONFIRM).
- Parent delete (T-090, needs H-5): the nightly-job function also removes profile photo files queued by parent_delete_child. Until it is deployed and scheduled, deleted children's photo files stay in the private bucket. Check the bucket is empty after a real delete test.
