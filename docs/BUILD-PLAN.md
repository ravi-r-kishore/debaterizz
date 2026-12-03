# DebateRizz build plan (for Claude Code)

Read `CLAUDE.md` first, then this file. The product requirements are in `docs/PRD.md`. The reasons behind the design are in `docs/FEASIBILITY.md`. The council's screens and tools are in `docs/COUNCIL-CONSOLE.md`, and the Operator and Deputy's in `docs/OPERATOR-CONSOLE.md`. Where this plan and the PRD disagree, **the PRD wins**; record the conflict in `PROGRESS.md` under "Notes".

Scope: PRD **Phase 1 (pilot MVP)** only. Phase 2 and 3 items are out of scope. Each task below is sized to finish in one working session. IDs are stable. Status lives in `PROGRESS.md`, not here.

---

## 1. Stack (fixed; don't swap without a PROGRESS note)

| Layer | Choice |
|---|---|
| Language | TypeScript, `strict: true`, no `any` without a comment explaining why |
| Web app | React 18, Vite, React Router, TanStack Query, Zod for input validation |
| Styling | Tailwind CSS with the design tokens as CSS variables (PRD section 12.3). Radix UI primitives for dialogs, menus, tabs, tooltips |
| Backend | Supabase: Postgres, Auth, Realtime (private channels), Storage, Edge Functions (Deno) |
| Database code | Plain SQL migrations in `supabase/migrations`. No ORM. Keep it portable |
| Tests | Vitest (unit), pgTAP via `supabase test db` (permissions), Playwright (browser journeys), axe (accessibility) |
| Hosting target | Cloudflare Pages (static). Supabase hosted project in Mumbai (`ap-south-1`) created by a human |
| Package manager | npm. Node 22 LTS |
| Forbidden | Paid services, ad or analytics scripts, third-party fonts or CDN scripts, browser `localStorage` for anything but the Supabase session, real child data anywhere in development |

## 2. Repository layout

```
04-App/
├─ CLAUDE.md                  rules for Claude Code
├─ PROGRESS.md                task ledger (the only status record)
├─ HUMAN-TODO.md              things only a person can do
├─ README.md                  how to start and resume
├─ docs/                      PRD, FEASIBILITY, BUILD-PLAN, DECISIONS, FEATURE-DECISIONS, legal/, runbooks/
├─ src/
│  ├─ app/                    router, layout, providers
│  ├─ components/             shared UI (DebateCard, TimerCard, ReviewCard, ...)
│  ├─ features/               one folder per feature: auth, consent, topics, dossiers, debates, live, scoring, xp, parent, council, operator, insights
│  ├─ lib/                    supabase client, timer engine, wsdc presets, sanitize, format
│  └─ styles/                 tokens.css, tailwind config
├─ supabase/
│  ├─ migrations/             numbered SQL files
│  ├─ functions/              Edge Functions
│  ├─ tests/                  pgTAP tests
│  └─ seed.sql                fake data only
├─ e2e/                       Playwright tests
├─ tools/                     autobuild.mjs, backup.mjs, check scripts
└─ public/                    icons, manifest, _headers
```

## 3. Rules that apply to every task

1. **Order:** do tasks in ID order inside a milestone, and milestones in order, unless a task is `[!]` blocked. Skip blocked tasks and take the next open one.
2. **Done means:** the "Done when" line is true **and** `npm run check` passes **and** the change is committed **and** the task is ticked in `PROGRESS.md` in the same commit.
3. **Security tasks (marked 🔒)** need tests written first. Don't tick them until the tests exist and pass. Add a line to `docs/HUMAN-REVIEW.md` listing the files a person must read.
4. **Human gates (marked ⛔ H-n):** do every part of the task that doesn't need the human item (code, tests against local services, docs, a dev-mode stub). Tick it with a note such as `(live step pending H-5)` and add the live step to `HUMAN-TODO.md`. Only mark `[!] BLOCKED-HUMAN H-n` when nothing useful can be done without the item, then move on to the next open task. Never invent keys, accounts or legal text.
5. **Content from the PRD:** copy numbers and wording from the PRD (timing presets, thresholds, roles, copy). If the PRD says CONFIRM, build it as a setting with the PRD's default, so it's easy to change.
6. **Child data:** development uses only the fake seed data. Passwords in seeds are throwaway and documented as such.
7. **Small commits:** `T-0xx: short summary`. One task, one commit, unless a task needs a separate fix commit.

---

## 4. Milestones and tasks

Legend: size S (under an hour), M (one session), L (split it if it runs long). 🔒 security-critical. ⛔ needs a human gate.

### M0. Foundations

| ID | Task | Done when | Size |
|---|---|---|---|
| T-001 | Scaffold the app: Vite, React, TypeScript strict, Tailwind, ESLint (with `jsx-a11y`), Prettier, Vitest, folder layout from section 2. Add scripts `dev`, `build`, `lint`, `typecheck`, `test`, `check` (runs lint, typecheck, test, build, and the guards from T-003). | `npm run check` passes on the empty app | M |
| T-002 | Design tokens and themes: all colours from PRD 12.3 as CSS variables, light and dark, Inter variable font self-hosted (Latin subset, weights 400 to 700), type scale, spacing, radius, shadows. Add a `/design` route (dev only) showing every token and component in light and dark. | A script computes contrast for every text and background pair and fails below 4.5 (3 for large text and icons). All pairs pass | M |
| T-003 | Build guards as tests: no `<script src>` or font link to another origin in built HTML; JS under 250 KB and CSS under 40 KB compressed; every `<img>` has `alt`; one `h1` per route. Wire into `npm run check`. | Each guard has a passing test and a failing example proving it works | M |
| T-004 | GitHub Actions: run `npm run check` on pull requests. Deploy workflow runs only on pushes to `main`. ⛔ H-1 | Workflow files exist and pass a dry run locally with `act` or are linted | S |
| T-005 | Local Supabase: `supabase init`, `config.toml` (email confirm on, signups on, JWT expiry 3600 s, refresh rotation on), scripts `db:start`, `db:reset`, `db:test`, `db:types`. Document the Docker-free fallback (hosted dev project) in `docs/runbooks/dev-setup.md`. ⛔ H-4 | `supabase start` and `supabase db reset` work, or the fallback is documented and `BLOCKED-HUMAN H-4` is recorded | M |
| T-006 | Typed Supabase client and environment handling: `src/lib/supabase.ts`, `.env.example`, a check that fails the build if a service-role key appears in `src/`. | Test proves the service key can't be imported by browser code | S |

### M1. Database, roles and permissions 🔒

| ID | Task | Done when | Size |
|---|---|---|---|
| T-010 🔒 | Migration: enums and core tables: `profiles`, `families`, `invites`, `consents`, `motions`, `dossiers`, `resources`, `blog_posts`, `settings`. Fields from PRD 10.2. `profiles.role` in (student, parent, mentor, council, operator). `profiles.status` in (pending, active, suspended). | Migration applies cleanly on a fresh database | M |
| T-011 🔒 | Migration: debate tables: `debates`, `debate_roles`, `signups`, `polls`, `ratings`, `scores`, `results`, `chat_messages`, `links`, `poi_queue`, plus timer state columns on `debates`. | Applies cleanly | M |
| T-012 🔒 | Migration: `xp_events`, `badges`, `user_badges`, `topic_votes`, `reports`, `audit_log`, `metrics_daily`, `contact_messages`. | Applies cleanly | S |
| T-013 🔒 | Row-level security for every table. Helper functions `is_student()`, `is_parent_of(child)`, `is_mentor()`, `is_council()`, `is_operator()`, `is_rostered(debate)`, `is_adult()`. Policies follow the PRD 2.3 matrix. Default deny. Council can't read parent email or phone. | Every table has RLS enabled; a test lists all tables and fails if any lacks it | L |
| T-014 🔒 | pgTAP permission tests, written **before** policies are finalised: for each role (anon, student, other student, parent, other parent, mentor, council, operator) and each table, assert what can be read, inserted, updated and deleted. Include: author can't approve own item; scores hidden until the result is published; Meet link only for rostered users; students never see parent contact data; students can't read other students' scores. | `supabase test db` passes, with at least 80 assertions | L |
| T-015 🔒 | Audit trigger: every insert, update and delete by council or operator on moderated tables writes to `audit_log`. `audit_log` allows insert only, never update or delete. Don't store personal data in it. | Tests prove tamper-proof and complete | M |
| T-016 | Seed data: fake people for every role (names like "Test Student 1"), 6 motions, 2 dossiers, 1 scheduled and 1 past debate. Clearly fake. | `supabase db reset` loads it and the permission tests still pass | S |

### M2. Accounts, consent and child safety 🔒

| ID | Task | Done when | Size |
|---|---|---|---|
| T-020 🔒 ⛔ H-3 | Parent registration: Google sign-in and email plus password. Email path needs the email service. Create a `families` row and a `parents` profile. Show the adult-and-guardian declaration and store it with a timestamp. | A parent can register in local dev. Email path is feature-flagged until H-5 is done | L |
| T-021 🔒 | Invite codes: council issues single-use codes (expiry in 14 days). Parent sign-up requires a valid code. Codes are random, 10 characters, and rate-limited on redeem. | Tests: reuse fails, expired fails, brute force is limited | M |
| T-022 🔒 | Edge Function `create-child`: parent adds a child (display name, grade 6 to 12, school as text, username, password). Creates an auth user with an internal made-up address that is never shown or used for mail. Profile starts as `pending`. No child email stored. | Function tests pass. Parent can't create a child under another family. Spike S3 result recorded in `docs/spikes/S3.md` | L |
| T-023 🔒 ⛔ H-7 | Edge Function `child-login`: username and password sign-in. Lock the account for 15 minutes after 6 failures. Require the Turnstile check after 3. Return a normal session. Never reveal whether a username exists. | Tests cover lockout, captcha requirement, and identical error text for unknown user and wrong password | L |
| T-024 🔒 | Consent records and screens: per-purpose switches (account, chat in debates, leaderboard, photo default off, email reminders). Each is saved with parent id, time and wording version. A child becomes `active` only when the account consent exists. Revoking it deactivates the child. | Tests prove: no consent means no login; revoke means logged out within one refresh | L |
| T-025 🔒 | Parent actions: reset child password (function), edit display name, change consent switches. Every action is audited. | Tests pass. A parent can't touch another family's child | M |
| T-026 🔒 | Operator "pending families" queue: shows new families with declaration time; approve, flag or request more info. Council and operator accounts require an authenticator app (TOTP). | Tests: council without TOTP is blocked from admin routes | M |
| T-026a 🔒 | First-admin bootstrap: `tools/bootstrap-admin.mjs` creates the Operator then the Deputy with separate admin accounts, refuses to run if an Operator exists, forces authenticator enrolment and recovery codes. No family can be approved until a Deputy exists; banner until then. Handing over (add new, then remove old, never fewer than two). OPERATOR-CONSOLE O-01 to O-05. | Tests: second run refused; approve blocked without a Deputy; an admin account has no parent powers | M |
| T-026b 🔒 | Set-password and recovery page. Route `/set-password`. Listen with `onAuthStateChange` for the `SIGNED_IN` (invite) and `PASSWORD_RECOVERY` events and read the session from the URL. Form: new password twice, 12 characters minimum, strength hint, calls `supabase.auth.updateUser({ password })`. Then send adult admins to `/enrol-authenticator` and everyone else to `/me`. Make `requestPasswordReset` and the invite emails redirect here (`SITE_URL/set-password`). An expired or reused link shows a plain message and a way to ask for a new one. Never put the password or tokens in a URL or a log. Also add a small Operator action "re-send admin invite" in the keys or council area only if it needs no new table. | Tests first: page without a session shows the expired-link message; mismatched or short passwords are refused; success calls updateUser once and redirects by role; no secret in any logged string | M |
| T-026c 🔒 | Authenticator enrolment and verify page. Route `/enrol-authenticator`: `supabase.auth.mfa.enroll({ factorType: 'totp' })`, show the QR and the manual key (render the QR from the returned `qr_code` data, no third-party call), ask for the 6-digit code, then `challenge` and `verify`. Route `/verify-authenticator`: for a returning admin with an enrolled factor at aal1, `challenge` and `verify` to reach aal2. Use `adminAccess.ts` results (`allow` or `enrol_authenticator`) to redirect `/operator/*`, `/council/*` and `/queue` to these pages, and send back to the page asked for after success. Recovery-code path: a field to use one of the 10 stored codes (one use each, hashes only), calling the existing recovery RPC, and tell the person to enrol a new authenticator straight after. Idle timeout and logout buttons stay as in T-028. Never show or log the TOTP secret after the enrol screen closes. | Tests first: aal1 admin is redirected to enrol or verify; wrong code is refused with plain text and no lockout leak; right code reaches aal2 and the original page; a used recovery code cannot be reused; non-admins never see these pages | L |
| T-026e | Signed-in state in the app shell. Header (and mobile menu) listens to `onAuthStateChange` and shows either "Log in" or the person's display name or email with a role chip and a "Log out" button (plus "Log out everywhere" from T-028 if present). Add links by role: Operator → `/operator`, Council → `/council`, parent or student → `/me`. After an email or Google sign-in, go to `?next=` if given, else by role: Operator or Council → `/operator` or `/council` (the admin guard then sends them to enrol or verify the authenticator), everyone else → `/me`. Student tab keeps working the same. Read the role from the profile row, never from user_metadata. No personal data in the URL. | Tests first: logged-out header shows Log in; signed-in header shows name and Log out; Log out clears the session and returns to `/`; redirect goes by role; `next` only accepts same-site paths | M |
| T-027 🔒 | Adult Mentor flow: register with an institutional email, verify it, apply; council recommends; operator approves. Mentors see only assigned debates and can't message anyone. | Tests pass for access limits | M |
| T-028 🔒 | Session hardening: 1-hour access token, refresh rotation, "log out everywhere" button, idle timeout of 60 minutes for adult admin roles. | Tests pass. Logout invalidates the refresh token | S |

### M3. App shell and public pages

| ID | Task | Done when | Size |
|---|---|---|---|
| T-030 | App shell: router, providers, sticky top bar (becomes a slide-out menu under 1024 px), bottom tab bar for logged-in phones (Home, Debates, Topics, Me; Queue for council), footer, theme toggle, toast system, empty and error states, skip-to-content link. | Playwright check at 375, 768 and 1280 px: no horizontal scroll, nav never wraps | M |
| T-031 | Public pages: Home (visible `h1`, three doors: parent create account / have invite code / log in; rotating word; how it works; upcoming debate preview cards; count-up numbers from a public totals function), About, How it works, Contact form (saved to `contact_messages`, rate-limited), Help (Childline 1098 and "report a concern"), Terms, Privacy, Code of Conduct. Legal pages render Markdown from `docs/legal/` and show "Last updated". ⛔ H-8 | Pages exist. Legal text is placeholder with a visible "DRAFT, needs review" banner until H-8 is done | L |
| T-032 | Auth screens: log in (tabs for Student, Parent, Mentor and council), sign up with invite code, forgot password (parents and adults only), show/hide password, instant field errors, loading states. | Keyboard-only run works; error text is tied to fields | M |
| T-033 | Student dashboard: next debate card, XP and streak panel (real data comes later), "things to do" list. | Renders with seed data, no unread-count badges | S |
| T-034 | Cookie and privacy notice: states that only essential storage is used, with a link to Privacy. | Test: no non-essential cookie is set | S |

### M4. Content and review queue

| ID | Task | Done when | Size |
|---|---|---|---|
| T-040 🔒 | Review-queue engine: submit, `PENDING_REVIEW`, `APPROVED`, `CHANGES_REQUESTED`, `REJECTED`, reason text, audit. Reusable `ReviewCard`. Database rule blocks approving your own item. | Tests: self-approval fails for every content type | L |
| T-041 | Motions and topics: propose a motion, topic list (category pills, search, 12 per page, server paging), topic page (breadcrumb, context, "Open all points", For and Against with counterpoints and source chips; two columns on desktop, two tabs on phones). | Playwright covers list, search, open-all, tabs | L |
| T-042 🔒 | Dossier builder core: sectioned dossier (motion and side, definitions, case for, case against, evidence list with https links, likely POIs, weighing) stored as Markdown. Sanitized rendering. States `DRAFT`, `PENDING_REVIEW`, and so on. "Faculty Verified" badge settable only by a mentor or council. See PRD 5.3. | XSS test strings are rendered inert; drafts are private to the author | L |
| T-042a | Guided editor: step-by-step on phones, outline on desktop; simple toolbar (bold, italic, lists, link) with no Markdown shown; Junior template with prompts, sentence starters and "See an example"; progress bar and word guide; 4,000-word and 20-link limits. | Keyboard-only run; screen-reader labels; axe passes | L |
| T-042b | Drafts and versions: autosave to the server every few seconds with a browser backup and a "Saved" note; offline-safe; up to 10 drafts; `dossier_versions` history; "Use as a starting point". | Test: close the tab and go offline mid-edit, nothing is lost | M |
| T-042c 🔒 | Paste and evidence rules: paste from Google Docs or Word keeps headings, lists, bold and links, strips everything else including images; "Paste a whole document" splits by headings; evidence chips with https-only and blocked-domain checks; no server fetch of links. | Fixtures from Docs and Word; XSS and `javascript:` links rejected | M |
| T-042d | Submit and My dossiers: submit checklist, status tracker (Draft, In review with queue position, Changes requested, Approved, Rejected), version note on edit-after-approval (old version stays live until the new one is approved). | Playwright: write, submit, request changes, resubmit, approve | M |
| T-042e | Reader tools: print-friendly layout and Save as PDF, Dossiers library page with filters (motion, level, side, verified), "report a broken link". | Print stylesheet check; filters work by keyboard | S |
| T-043 | Resource library: chip filters (format, level, topic), sortable table (cards on phones), server paging, submission through the queue. | Playwright covers filters and keyboard use | M |
| T-044 | Topic voting for the next debate, and per-topic Agree/Disagree poll (before and after). One vote per student per topic. | Tests: duplicate vote is rejected | M |
| T-045 | Blog: council writes, one-click approve, public pages with SEO meta and structured data. No student names or photos on public pages. | Test scans public pages for student names | M |
| T-046 | Council queue page: oldest first with age chips, claim (30 minutes), preview, **Approve** (2-minute undo), **Request changes**, **Reject**, **Escalate**, per-type checklists, keyboard keys, works well on a phone. Specification: `docs/COUNCIL-CONSOLE.md` section 3. | One person can clear 10 items in under 5 minutes in a Playwright run | M |
| T-046a 🔒 | Council access and onboarding: council flag set only by operator, parent "council service" consent required, authenticator app and recovery codes, first-login checklist and handbook page, view toggle, step-up code for sensitive actions, **Practice queue** of made-up items. COUNCIL-CONSOLE C-01 to C-07, C-102. | Tests: flag refused without consent; no council area without TOTP; practice items never appear live | L |
| T-046b | Council Today screen and cover: cards for queue, reports, debates, codes; "away until"; in-app notices only (children have no email); overdue items over 5 days escalate to operator and deputy by email. C-10 to C-13, C-29. | Test with a mocked clock for the 5-day escalation | M |
| T-046c 🔒 | Review extras: section comments for dossiers and the author's view of them, "Fix typos" council edit (new version, undoable by author), escalation to operator with locked item. C-24 to C-27. | Tests: council edit is marked and reversible; escalated item can't be approved by council | M |
| T-046d 🔒 | Reports, hide and mute: reports inbox, dismiss, **hide** (soft, author and staff still see it), **mute** (rest of the debate, 24 hours at most), required reasons, escalate with the always-escalate list, case notes, operator "Hidden by council" review list, reporter thank-you. C-60 to C-67. | Tests: council can hide and mute; council is denied suspend, remove, delete, password reset and parent contact reads; expiry of mutes works | L |
| T-046e | Council tools: bounded settings (slow mode, word filter adds, blocked-domain adds, XP values within limits), student directory without identifying details, recommend a mentor or council member, "Ask the operator" form, weekly summary email to the operator, year-end removal of the flag. C-30 to C-36, C-80 to C-82, C-101, C-103. | Tests: removals need operator; directory shows no real names or contacts | M |
| T-047 🔒 | Profile photos: allowed only if the parent photo consent is on; resize on upload to a small square, JPEG or WebP only, size limit; council approves before it shows; default avatars otherwise; never shown on leaderboards or in chat. | Tests: no consent means upload blocked; unapproved photo not visible to others | M |

### M5. Debates: scheduling, roster, Meet link

| ID | Task | Done when | Size |
|---|---|---|---|
| T-050 | Council schedules a debate: motion, preset (Standard, Short), date and time in IST, number of judges, edit and cancel. | Validation tests; times shown correctly for IST | M |
| T-051 | Sign-up and roster: students apply as speaker (with preferred side) or watcher; mentors as judges; council assigns 6 speakers (Prop 1 to 3, Opp 1 to 3) and up to 2 moderators, 1 to 3 judges. Rules enforced in the database. | Tests: no double roles; cap of 8 active roles | L |
| T-052 | Debate list and detail pages: filter chips Upcoming/Live/Past, status chip, seats left, roster display. | Playwright covers filters | M |
| T-053 🔒 | Meet link: moderator pastes a link (must be `https://meet.google.com/...`), stored, returned **only** to rostered users, shown as an "Open Meet" button with the join-muted reminder banner. | Tests: a non-rostered student can't fetch the link by any route | M |
| T-054 ⛔ H-5 | Edge Function `send-weekly-invite`: sends role assignments and the weekly invite in batches (stay under the daily limit), copies the parent for children under 13, has an unsubscribe record. In dev, writes to a log instead of sending. | Dev mode logs mails; batch logic tested | M |

### M6. The live debate page 🔒

| ID | Task | Done when | Size |
|---|---|---|---|
| T-060 | Timer engine as a pure library (`src/lib/wsdc`): presets (Standard 5 and 3 minutes, Short 4 and 2), speech order, reply order (Opposition first), protected time, state machine, no UI. | Unit tests cover every transition, pause, resume, and overrun | M |
| T-061 🔒 | Shared timer: server holds the state. Moderator controls call a database function that checks the role. Browsers count locally from the server start time and correct for clock offset. A private realtime channel per debate with access rules on `realtime.messages`. Reconnect restores state. | Two browsers stay within 1 second. A non-moderator's control attempt fails | L |
| T-062 | Call clock: moderator starts it when the Meet call begins. Warnings at 50 and 55 minutes, and a plain restart guide. | Unit and browser tests with a mocked clock | S |
| T-063 | POI and open-floor queue: request, accept or decline, order, rate limit per user, keyboard shortcut P. Realtime. | Tests: limits hold; speaker-only accept | M |
| T-064 🔒 | Side panel: chat (slow mode, word filter from `settings`, per-user rate limit, length cap, moderator delete and mute, pause feed), source link chips (https only, blocked-domain list), and a poll tab. | Tests: blocked message disappears for watchers within 2 seconds; unsafe link rejected | L |
| T-065 | Audience poll before and after, batched live counts, shift bar shown only after voting closes. | Tests: one vote each; counts batched | M |
| T-066 | Assemble the debate page to PRD 12.6: layout for phone and desktop, dark by default, timer announcements through `aria-live` every minute and at 30 and 10 seconds, keyboard help dialog. | axe passes. Keyboard-only run works. Reduced motion respected | L |
| T-067 | Load test: a script opens 70 simulated viewers and 8 active users for a 10-minute simulated debate and counts connections and messages. Write the result to `docs/spikes/S4.md` and compare with limits. ⛔ H-3 | Report exists; fails the task if connections reach 150 or messages exceed 200,000 per hour-long debate | M |

### M7. Judging, results and recap

| ID | Task | Done when | Size |
|---|---|---|---|
| T-070 🔒 | Judge scoring: style, content, strategy (1 to 5 each, mapped to 40/40/20), required written feedback, winner pick, several judges averaged. Hidden from everyone but judges and council until published. | Tests for hiding and averaging | L |
| T-071 | Audience ratings: arguments, delivery, persuasiveness (1 to 5). Show an average only when 3 or more people rated. No free-text. | Test for the 3-rater rule | M |
| T-072 🔒 | Results and recap: chair or council writes a human recap, it goes through the review queue, and publishing reveals scores to speakers and triggers XP. | Tests for the reveal and XP trigger | M |
| T-073 | "My feedback" page: a speaker sees only their own scores and judge notes. | Test: can't see another speaker's | S |

### M8. Engagement

| ID | Task | Done when | Size |
|---|---|---|---|
| T-080 | XP engine: values in `settings`, idempotent events (same action never awards twice), badge gallery with earned and locked tiles, Weekly Champion and Audience Favourite. | Idempotency tests | M |
| T-081 | Weekly streak with the flame icon, a one-tap "exam week" freeze, and no loss messaging. Leaderboards: Global and This week, display names only, no photos, parent opt-out. | Tests for freeze and opt-out | M |
| T-082 | Nightly job (Edge Function on a schedule): weekly champion, badge awards, streak rollover. | Job is idempotent and tested | S |

### M9. Parent rights, safety and operator tools 🔒

| ID | Task | Done when | Size |
|---|---|---|---|
| T-090 🔒 | Parent dashboard: children, consent switches with one-line explanations, XP history only (no activity trail), **export** (a zip of the child's rows as JSON and Markdown), **delete** with a confirm step. | Test: deleting removes the child's rows everywhere, leaves the audit entry without personal data | L |
| T-091 🔒 | Report button on every user-written item. Report inbox for council and operator with status and notes. Items reported twice are hidden pending review. | Tests for routing and hiding | M |
| T-092 🔒 | Retention jobs: chat deleted after 90 days; accounts inactive 12 months get a warning, then are deleted. Values come from `settings`. | Tests with a mocked date | M |
| T-093 | Operator tools base: audit log viewer (filters, search, CSV export, lookup reasons, monthly review tick), mentor approvals, council appointments and removal with term dates and consent check. O-40, O-41, O-90 to O-93. | Only operator and deputy roles can open them; log can't be edited | M |
| T-093a | Operator Today screen: cards, health strip with free-plan gauges and backup and keep-alive heartbeats, away mode, weekly summary email, admin access log form, key rotation checklist. O-10, O-11, O-20 to O-23, O-100, O-101. | Mocked-data render; gauges turn amber at 70% and red at 90% | M |
| T-093b 🔒 | Accounts: lookup (reason required), account page, lock and unlock with template email to the parent, remove from a debate, remove account (30 days) and delete now, appeals notes, parent lost-email recovery. **Second adult confirms** removals, deletions and email changes. O-30 to O-39. | Tests: no reason means refusal; same adult can't confirm; operator can't change a child's password or consent | L |
| T-093c 🔒 | Data requests: request log, identity checks, access export for non-dashboard cases, correction, withdraw consent (lock then 30-day deletion), erasure with anonymised content and a minimal consent tombstone, due dates and reminders, complaints. O-50 to O-58. | Test after erasure: profile, family link and chat gone; tombstone only | L |
| T-093d 🔒 | Serious concerns: escalations list with levels, restricted incident record with content copy and timeline, contact sheet, urgent alerts to both adults, maintenance switch, breach templates. O-70 to O-76. | Tests: council can't open incidents; maintenance switch ends sessions | M |
| T-093e | Hidden by council list (confirm, restore, escalate), permanent takedown with 90-day restricted copy and second adult, outside complaints form on Contact page, reports over 48 hours list. O-60 to O-63. | Tests: hide is reversible; takedown needs a second adult | M |
| T-093f 🔒 | Settings and legal text: settings editor with ranges and history, versioned legal documents with diff, two-adult publish, re-consent flag and 14-day grace, filter removals. O-80 to O-83. | Tests: one adult can't publish; re-consent flag locks child accounts after grace | M |

### M10. Insights and settings

| ID | Task | Done when | Size |
|---|---|---|---|
| T-100 🔒 | `metrics_daily` nightly job and the Insights page (PRD 13.1): the metric groups, totals only, hide any count under 5, no names. Weekly summary email to the operator. | Test fails if any metric query can return rows with a user id | L |
| T-101 | Council settings page: XP values, protected-time defaults, word filter, blocked domains, retention periods. Every change audited. | Tests for permission and audit | M |

### M11. Hardening

| ID | Task | Done when | Size |
|---|---|---|---|
| T-110 🔒 | Security headers in `public/_headers`: strict content security policy (no inline scripts, `frame-ancestors 'none'`), Referrer-Policy, Permissions-Policy, X-Content-Type-Options. DOMPurify on all rendered user text. `npm audit` clean for high severity. Secret scan in `check`. | A test fetches built output and checks the headers and the CSP | M |
| T-111 | PWA: manifest (name DebateRizz, standalone, orientation any, icons 192 and 512 maskable), service worker caching the app shell only, never private data. | Lighthouse PWA install check passes | M |
| T-112 | Accessibility pass: axe on every route in light and dark, keyboard journeys for the debate page, reduced-motion tests, Lighthouse accessibility score of 90 or more. | All pass in CI | M |
| T-113 | Performance pass: route code splitting, font subset, image rules, budgets enforced. | Budgets from T-003 still pass; Lighthouse performance 85 or more on mobile settings | M |
| T-114 | Playwright end-to-end suite for 8 journeys: parent sign-up to consent to child login; invite code lifecycle; propose and approve a motion; schedule a debate and set roster; a three-browser live debate; judge scoring and publish; report and takedown; parent export and delete. | All 8 pass on a fresh database | L |

### M12. Operations and launch

| ID | Task | Done when | Size |
|---|---|---|---|
| T-120 🔒 ⛔ H-9 | Keep-alive and backup: a scheduled Cloudflare Worker (or GitHub Action) pings the project weekly; `tools/backup.mjs` makes an encrypted export; a `restore` doc and a restore test on a fresh local database. | Restore test passes | M |
| T-121 | Deployment docs: Cloudflare Pages settings, environment variables, how a human applies migrations to the live project, redirect URLs, email service setup, region check. ⛔ H-1 to H-7 | `docs/runbooks/deploy.md` complete and checked line by line against the real steps | M |
| T-122 | Student contributor docs: `CONTRIBUTING.md`, architecture overview, glossary, and runbooks for incidents, data breach, data requests, takedowns, break-glass log, restore, and "council on holiday". | Docs reviewed for plain language | M |
| T-123 | Acceptance traceability: a table mapping each PRD section 14 criterion to a test, and a list of anything untested. | Table complete; gaps listed in `PROGRESS.md` | S |
| T-124 | Final review: run everything, write `docs/RELEASE-NOTES.md`, list unresolved CONFIRM items and open human gates. | Notes written; `PROGRESS.md` shows only human gates open | S |

### M13. Visual design and brand (PRD section 12)

| ID | Task | Done when | Size |
|---|---|---|---|
| T-130 | **Design audit and component kit.** Read PRD section 12 first; where a general design skill disagrees with it (one font family, no gradient text, no glow, no blur, solid cards), the PRD wins. Check `src/styles/tokens.css` against the PRD 12.3 tables (all eight brand and meaning tokens, six neutrals, light and dark) and fix any difference. Inter variable, weights 400 to 700 only, Latin subset under 100 KB, preloaded, self-hosted. Type scale, 4 px spacing steps, radii (8, 12, 16, pill), card elevation, 2 px focus ring, 44 px touch targets as tokens or Tailwind theme values. One outline icon set (Lucide, imported per icon so the bundle stays small). Build the PRD 12.11 components on accessible primitives (Radix or similar): Button, Field, Chip, Card, Tabs, Dialog and ConfirmDialog, Menu, Toast, Spinner, EmptyState, StatusChip (Live, Upcoming, Past, Pending, Approved, Rejected, each with word plus icon), SideBadge (Proposition square icon in blue, Opposition circle icon in orange). Add a dev-only `/design` route showing every component in light, dark, 375 px and 1024 px. | Tests first: token values equal the PRD tables; contrast test still passes with any new colour; no component renders colour as its only cue; `/design` renders with no axe errors in light and dark; first-load JS and CSS budgets still pass | L |
| T-131 | **Logo, favicon and app icons.** Draw the DebateRizz wordmark plus the symbol of two overlapping speech bubbles (one in `--prop` with a square corner cue, one in `--opp` with a round cue) as hand-written SVG. Works in one colour and at 32 px. Light and dark versions, favicon (SVG plus 32 px PNG), 192 and 512 px PWA icons including maskable, Apple touch icon, and `theme_color` and `background_color` in the manifest from the tokens. No Debatrix or Teen Debater look: no red on navy, no yellow bar. Alt text on every use. | Tests first: manifest values match tokens; icon files exist at the sizes named; logo has a text alternative; the PWA test and perf budgets still pass | S |
| T-132 | **App shell visual pass.** Apply the kit to the shell (needs T-026e, the signed-in header). Sticky top bar: logo left, up to 5 links, account menu right with display name, role chip and Log out; current page highlighted. Under 1024 px it becomes a slide-out menu and never wraps. Phones get the bottom bar for logged-in users: Home, Debates, Topics, Me, plus Queue for council. Footer with Terms, Privacy, Contact, Code of Conduct, Last updated and report-a-problem. Theme toggle (follows the device on first visit; dark by default only inside the live debate page). `lang="en-IN"`. Skip-to-content link. Cookie and privacy notice restyled, still information-only. | Tests first: no horizontal scroll or nav wrap at 375, 768, 1024, 1280 (Playwright once T-150 is done, jsdom class checks before); axe clean in both themes; keyboard can reach and close the slide-out menu | M |
| T-133 | **Home page to PRD 12.6.** Visible `h1`, a one-line promise, three doors ("I'm a parent: create a family account", "I have an invite code", "Log in"), the rotating-word line, How it works in 3 cards, who it's for (students and mentors), preview cards of upcoming debates (details after login), About numbers with a one-time count-up. Soft hero background only (no gradient text, no particles, no student names, faces or testimonials). Illustrated SVG tiles, no stock photos. Copy in short plain sentences, second person. | Tests first: exactly one visible h1; three doors link to the right routes; counters show the final number and the rotating word stays on the first word under reduced motion; no external request | M |
| T-134 | **Public pages and legal layout.** About, How it works, Help, Contact (topic drop-down and the outside-complaints form from T-093e), Blog list and post (18 px reading size, 720 px width), Terms, Privacy and Code of Conduct with a clickable table of contents and Last updated. Friendly 404 and error pages that say what happened and how to go back, never a stack trace. Placeholder legal text stays marked as a draft until H-8. | Tests first: each page has one h1, ordered headings and landmarks; legal pages show a table of contents and a date; error page shows no technical text | M |
| T-135 | **Auth and onboarding screens visual pass.** Login (Student, Parent or adult tabs, the adult tab clearly named; Forgot password link visible on every tab, with the student tab saying a parent resets it), sign-up, invite-code entry, forgot and set password, authenticator enrol and verify, recovery-code use. Labels above fields, errors in words tied to the field, show or hide eye, one primary button per screen, spinner on submit. Plain language: say what each step is for. QR block with the manual key beneath it. | Tests first: every field has a visible label; errors use aria-describedby; Forgot password is reachable from every login tab; the QR page has a text alternative | M |
| T-136 | **Dashboard, debates list, topics and resources visual pass.** Dashboard: next debate card, XP and streak, Things for you to do, no unread badges. Debates list: filter chips (Upcoming, Live, Past), search, DebateCard with motion, IST date and time, preset, seats left and status chip; a pulsing dot plus the word Live. Topic page after Debatabase: breadcrumb, title, date, context, Open all points, Points for and against (two columns on desktop, two tabs on phones, each point collapsible with counterpoint and source chip), poll bar on top, category pills, 12 per page. Resource library: chip filters over a sortable table (cards on phones), server paging, keyboard filters. Friendly empty states with a next action. | Tests first: filters work by keyboard; topic page collapses and expands points; table becomes cards below 640 px; empty states show a next action | L |
| T-137 | **Debate page visual pass (the hero).** Timer card with tabular numbers, 48 px on phones and 72 px on desktop, speech name and side colour with the side word and shape; speaker strip of six numbered slots; POI queue with Accept and Decline; side panel as tabs (Chat, Links, Poll) in a half-height bottom sheet on phones and a right column on desktop; sticky left column on desktop; Open Meet button and the join-muted banner; dark by default here. Timer never animates its digits; screen-reader announcements stay once a minute and at 30 and 10 seconds. After the debate: scores, feedback and vote shift bar. | Tests first: layout switches at 1024; timer uses tabular numbers; no animation on digits; Chat, Links and Poll are reachable by keyboard; new chat does not take focus | L |
| T-138 | **Council, dossier and parent area visual pass.** Council queue as one ReviewCard per item with large Approve and Request changes buttons, a one-line reason box and a preview, oldest first, usable on a phone. Dossier editor and reader (18 px, 720 px). Parent area: one page per child, ConsentSwitch rows each with a one-line explanation, and a Delete my child's data action with a confirm step. Plain language throughout. | Tests first: Approve and Request changes are at least 44 px; each consent switch has an explanation and a name; delete needs a confirm step | M |
| T-139 | **Motion and polish.** Only the six functional animations from PRD 12.7 (fade and slide up 200 to 300 ms, hover and press, Live pulse, spinner, count-up, rotating word, toast in and out) and none of the dropped ones. A single reduced-motion rule turns all of them into instant changes. Nothing flashes more than 3 times a second. Toasts stay 4 s. Loading states use Spinner or skeleton rows. | Tests first: under prefers-reduced-motion no transition or animation remains and counters show final values; the dropped animations do not exist in the CSS | S |

### M13b. Neon dark redesign (docs/design/README.md)

Read `docs/design/README.md` first for every task here. It overrides PRD 12.3 colour and the no-glow, no-gradient-background, no-light-theme rules. Tests first as always. The screens are in the Claude Design canvas linked in that README; the real flows, copy and permissions stay as built. Use the look, not the sample content.

| ID | Task | Done when | Size |
|---|---|---|---|
| T-160 | **Neon tokens, dark only.** Replace `src/styles/tokens.css` with the dark-only set in `docs/design/tokens.json` (names in README section 2). Keep the old names as aliases so screens not yet restyled still work: `--prop` and `--xp` and `--success` to gold, `--opp` and `--danger` to red. Remove the light theme, the theme toggle and the `prefers-color-scheme` code; add `<meta name="color-scheme" content="dark">`. Update `tailwind.config.js` and `src/styles/contrast.ts`. Relax the guards that forbid glow and gradients (`src/components/ui/ui.test.tsx`: "no blur or glow" and "no hard-coded colour, gradient text, blur or glow"; `src/features/public/HomePage.test.tsx`: bg-gradient and blur; the `Card.tsx` comment) to: no hard-coded colours, no gradient text, no backdrop blur, and the one glow recipe in README section 2 allowed. | Tests first: the tokens test checks every value in README section 2; text pairs reach 4.5 and input borders 3; no light theme or toggle remains; the alias names resolve; a gradient on text still fails the guard | M |
| T-161 | **Image pipeline and Art component.** Copy the `.webp` files and `share-og.jpg` from `docs/design/assets/` to `public/images/`. Add `src/components/art/Art.tsx` (name, optional priority, className) that renders `<img alt="">` with explicit width and height, `decoding="async"`, lazy unless `priority`, and `fetchpriority="high"` for the hero. A typed map from name to file and pixel size. `motionCover(category)` returns one of the six covers or the default (README section 3). A tools check fails if any `.webp` in `public/images` is over 150 KB or the `.jpg` over 300 KB. | Tests first: every mapped file exists and is within its limit; every rendered image has width and height; only the hero is eager; unknown categories get the default cover; first-load JS is unchanged | S |
| T-162 | **Component kit restyle.** Restyle `src/components/ui` to the new tokens: Button (red primary with the soft glow and black text, outline secondary, white, ghost), SideChip and SideBadge (Proposition gold with a square, Opposition red with a circle, always with the word), XpBadge (gold), Card (solid, border, radius 22), chips and filter pills, inputs and selects (raised surface, 48 px high, 3:1 border), white 2 px focus ring, eyebrow label, progress bar, tabs. Keep every prop and test id. | Tests first: each component uses only its tokens; every control shows the focus ring; touch targets are at least 44 px; no hard-coded colour | M |
| T-163 | **Home and public pages restyle** (Screens: Home). Hero with `hero-desktop` and `hero-mobile`, eyebrow, headline "Pick a side. Win the room.", live debate cards with motion covers, How it works with the three step images, XP section with the badge row, safety strip, closing band with `cta-band`, footer. Where the design shows one "Start debating" button, keep the three doors from T-133 (parent registers, invite code, log in). About, How it works, Help, Contact, legal pages and ErrorBoundary pick up the tokens. | Tests first: one visible h1; the hero is the only eager image; every image has width and height; the three doors, safety strip and footer links remain; no horizontal scroll rules at 375 and 1280 | M |
| T-164 | **Login and sign-up restyle** (Screens: Login, Sign up). Login: art panel (`hero-mobile`) beside the form; the Student and Parent tabs, the visible Forgot password link and the lockout behaviour stay. Sign-up: stepper, "what we collect" and "what we never do" cards, a waiting-for-parent state. Use the look only: the Sign up screen shows a child sending a parent's email, but the real flow (parent registers, creates the child account, consent before activation) stays exactly as built. | Tests first: labels on every field; the consent steps, copy and lockout tests still pass unchanged; focus order is visual order | S |
| T-165 | **Debates, topic, dossier and debate room restyle** (Screens: Debates, Debate room, Topic dossier). Debate cards with motion covers from `motionCover`, filter pills, pitch card; topic and dossier header with the cover; debate room header, side panels with slot rows, pre-vote bar (gold and red), room details, prep card. The timer, chat, poll, meet panel and sheet keep their structure and tests; only colour and shape change. | Tests first: Proposition and Opposition always carry the word and the shape; cards link by the motion title; the T-137 debate-room tests pass unchanged | M |
| T-166 | **Dashboard, council queue and parent area restyle** (Screens: Dashboard, Review queue). Dashboard level card, stats, next-up card, submissions with status words, badges card with the three badge images, mentor feedback, recommended motions. Council ReviewCard with Approve, Request edits and Reject, filter pills, quick check, Faculty verified chip. Parent area, blog, resources, insights and operator pages get the tokens. Then a sweep: remove any hard-coded hex and any Tailwind `blue-`, `orange-`, `indigo-`, `amber-` or `green-` class left in `src`. | Tests first: a guard test fails on any hard-coded hex or banned palette class in `src`; status is always a word as well as a colour; the existing council and parent tests pass unchanged | M |
| T-167 | **Brand assets: logo, icons, manifest, share image.** Recolour the two-bubble symbol (Proposition bubble gold with a square cue, Opposition bubble red with a round cue) on black; regenerate favicon, 192 and 512 px icons, maskable icon and Apple touch icon; manifest `theme_color` and `background_color` set to the bg token; `og:image` and `twitter:image` use `public/images/share-og.jpg` with width and height meta and `twitter:card` set to `summary_large_image`. | Tests first: the manifest values match the tokens; the icon files exist at the sizes named; the meta tags are present; `share-og.jpg` is at most 300 KB; the logo still has a text alternative | S |

### M14. Missing screens (data layers exist, screens do not)

| ID | Task | Done when | Size |
|---|---|---|---|
| T-140 | **Parent dashboard screen (PRD criterion 11).** Wire the T-090 library: children list, consent switches, XP history only, Export (zip of JSON and Markdown) and Delete with a confirm step, link in the shell and in the dashboard. Parent sees only their own family. | Tests first: parent cannot see another family; export and delete call the existing functions; delete needs a confirm; screen has no activity trail | M |
| T-141 | **Report button and dialog everywhere.** Wire the T-091 `submit_report` into a Report button and dialog on every user-written item (topic, dossier, blog, chat, resource), plus the council and Operator report inbox with status and notes. | Tests first: dialog sends a category; a reported item shows the reported state to the reporter; inbox lists by oldest | M |
| T-142 | **Debate-flow screens: ballot, rating, results, recap.** Judge ballot, audience rating (average only after 3 raters), results and recap page, and the My feedback link from the dashboard. Also the council scheduler, sign-up and roster screens and weekly-invite screen if T-050 to T-054 listed any as not done, plus the invite-code entry screen and the mentor apply and queue screens (T-021, T-027, T-032). | Tests first: scores hidden until published; no free text in audience rating; roster and scheduler screens call the existing functions | L |
| T-143 | **Engagement screens and XP awards.** Badge gallery with BadgeTile (earned and locked), flame icon and one-tap exam-week freeze with no loss wording, Global and This week leaderboards (display names only, parent opt-out), dashboard showing real XP and streak. Add the missing XP hooks for sign-up, approved motion and approved dossier (settings already exist). | Tests first: XP awards are idempotent; leaderboard shows no photos or real names; streak copy never shames | M |
| T-144a | **Operator screens: accounts and data requests.** Accounts search and page with a reason box, lock and unlock with the template email text, remove from debate, remove account and delete now (two-adult rule), appeals notes; data request log, identity-check record, export, correction, withdraw consent and erasure pages (OPERATOR-CONSOLE O-10 onward). | Tests first: lookup without a reason is refused; second adult required for delete; every page behind the aal2 guard | L |
| T-144b | **Operator screens: concerns, incidents and maintenance.** Escalations list with levels, restricted incident record with timeline, contact sheet, urgent alerts to both adults, maintenance switch and the Back soon page, breach checklist. | Tests first: incident pages are Operator and Deputy only; maintenance page shows no technical text | M |
| T-144c | **Operator screens: hidden items, takedowns, settings and legal, hand-over.** Hidden by council list (confirm, restore, escalate), takedown confirm list, reports over 48 hours, settings editor with ranges and history, legal editor with diff and two-adult publish, filter removals, the Deputy banner and the hand-over buttons (add new, then remove old, never fewer than two). | Tests first: hand-over refuses to leave fewer than two admins; legal publish needs a second adult | L |
| T-145 | **Council queue preview extras.** Comment box, Fix typos and Escalate buttons in the queue preview, the author's feedback and Undo link on the dossier page (T-046a to T-046c not-done notes). | Tests first: Undo only for the approver within 2 minutes; author sees feedback text | M |
| T-146 | **Login lockout tests (PRD criterion 9).** Write the missing tests for 3 wrong passwords showing the CAPTCHA and 6 wrong passwords locking for 15 minutes, in the database test and the function test, and confirm the numbers against the CONFIRM list. | Tests: lock after 6, unlock after 15 minutes, identical error text for unknown user and wrong password | S |

### M15. Real-browser checks and live operations

| ID | Task | Done when | Size |
|---|---|---|---|
| T-150 | **Playwright and Lighthouse setup.** Add Playwright and a Lighthouse CI run as dev tools (pinned versions, lockfile committed). The agent writes the config and scripts and documents the one human command `npx playwright install chromium`; do not try to install browsers if the session forbids it, mark `BLOCKED-HUMAN` with the exact command instead. Unblocks T-114. | `npm run e2e` runs a smoke test against the dev server; `npm run lighthouse` runs on a build; both documented in CONTRIBUTING.md | M |
| T-151 | **Browser checks for the PRD criteria.** After T-150: 375 px no horizontal scroll, top bar one line at 1024, Lighthouse accessibility 90 or more and performance 85 or more on mobile settings, reduced-motion counters, keyboard-only debate page, CSP blocks nothing the app needs (narrow the Supabase wildcard in `public/_headers` to the real host). Fix what fails. Update `docs/ACCEPTANCE-TRACEABILITY.md` rows 12, 14, 16, 22. | All four rows change from Gap or Partly to Covered; scores recorded in docs/spikes | M |
| T-152 | **Scheduled jobs workflow.** A GitHub Actions workflow `schedule.yml` (free on a public repo) that POSTs daily to the `nightly-job` and `send-weekly-invite` functions with the header `x-scheduler-secret` from repository secrets `SCHEDULER_SECRET` and `SUPABASE_FUNCTIONS_URL`. Never print the secret. Documented in `docs/runbooks/deploy.md`; the human adds the two secrets in GitHub. | Tests first: workflow file passes a guard test (no secret echoed, correct header, cron present); runbook updated | S |
| T-153 | **Split CI from deploy.** Rename the workflow that runs `npm run check` to CI (runs on every push and pull request, needs no secrets), and keep Cloudflare direct upload as an optional second job that only runs when the Cloudflare secrets exist. Cloudflare Pages already builds from Git, so a failing optional step must never mark CI as failed. Keep the fake test environment values in `vite.config.ts`. | Tests first: guard test reads both workflows; CI job has no secrets references | S |

---

## 5. Definition of done for the whole build

- All tasks `[x]`, or `[!]` only for human gates listed in `HUMAN-TODO.md`.
- `npm run check`, `supabase test db`, and `npx playwright test` all pass on a fresh clone and a fresh database.
- `docs/HUMAN-REVIEW.md` lists every security-critical file for a person to read before any real child's data is added.
- No placeholder legal text is presented as final.
- The PRD section 14 traceability table has no unexplained gaps.
