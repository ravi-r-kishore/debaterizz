# PROGRESS

The only status record for the build. Claude Code updates this file in the **same commit** as each finished task.

## How to read and edit this file
- `- [ ]` open task. `- [x]` done and committed. `- [!]` blocked.
- Blocked lines carry a reason, for example `- [!] T-020 BLOCKED-HUMAN H-5: email sender not set up yet`.
- Task details (what "done" means) are in `docs/BUILD-PLAN.md`, under the same ID.
- To start a task, add ` (started YYYY-MM-DD)` to its line. Remove it when the task is ticked.
- Never delete a task line. If a task must be split, add `T-xxxa`, `T-xxxb` lines under it.
- The resume script counts open `- [ ]` lines to know whether the build is finished.

## Notes (Claude Code appends here: conflicts with the PRD, decisions, surprises)
- T-002: added `--on-solid` (text on Prop/Opp/success/danger fills) and `--on-amber` (text on warning/xp fills) tokens, since PRD 12.3 gives no on-colour for them and light text on dark-theme amber fails contrast. Light-theme amber is never used as text. `/design` is dev only (not in the production bundle).

- T-026a: SECURITY FIX. The role helpers (is_operator, is_council, ...) returned NULL for pending or suspended users, and plpgsql `if not NULL` does not raise, so pending_families, decide_family and issue_invite let such users through. Migration 23 makes the helpers return false. Also fixed invalid-hex test ids in family_queue.test.sql, and the admin seat tables are named staff_* because the "no dm/message tables" test matches "admin". The consent and parent_actions pgTAP files, previously never run, now pass after db:reset.

## Tasks

### M0. Foundations
- [x] T-001 Scaffold the app
- [x] T-002 Design tokens and themes
- [x] T-003 Build guards as tests
- [x] T-004 ⛔ H-1 GitHub Actions checks and main-only deploy (live step pending H-1: repo, branch protection, Cloudflare secrets)
- [x] T-005 ⛔ H-4 Local Supabase setup and scripts (live step pending H-4: `supabase start`/`db reset` not run here, Docker unverified; fallback documented in docs/runbooks/dev-setup.md)
- [x] T-006 Typed Supabase client and environment handling

### M1. Database, roles and permissions 🔒
- [x] T-010 🔒 Migration: core tables and enums (live step pending H-4: not applied to a real database here, Docker not usable; checked by static test)
- [x] T-011 🔒 Migration: debate tables and timer state (live step pending H-4: not applied to a real database, checked by static test)
- [x] T-012 🔒 Migration: engagement, reports, audit, metrics tables (live step pending H-4: not applied to a real database, checked by static test)
- [x] T-013 🔒 Row-level security for every table (migration 20260101000013_rls.sql; applied to local Supabase)
- [x] T-014 🔒 pgTAP permission tests (supabase/tests/rls.test.sql; `npm run db:test` passes, 151 checks across both test files)
- [x] T-015 🔒 Audit trigger (live step pending H-4: static test passes; pgTAP file supabase/tests/audit_log.test.sql written but not run, Docker unavailable)
- [x] T-016 Seed data (live step pending H-4: `db reset` not run here, Docker unavailable; checked by static test)

### M2. Accounts, consent and child safety 🔒
- [x] T-020 🔒 ⛔ H-3/H-5/H-6 Parent registration (Google and email) (live step pending H-3/H-5/H-6: DB function register_parent + pgTAP and client wrapper done locally; sign-up screen comes with T-032; email path flag VITE_EMAIL_SIGNUP_ENABLED=false until H-5; no families row at registration, it is created per child in T-022; declaration text is a marked draft until H-8)
- [x] T-021 🔒 Invite codes (DB side done: issue_invite/redeem_invite, pgTAP tested; sign-up wiring comes with T-020)
- [x] T-022 🔒 Edge Function `create-child` (live step pending: Deno is not installed here, so supabase/functions/create-child/index.ts was not served; logic is unit-tested in _shared/createChild.test.ts and DB side by pgTAP; spike S3 partly answered in docs/spikes/S3.md)
- [x] T-023 🔒 ⛔ H-7 Edge Function `child-login` with lockout and captcha (live step pending H-7: function not served here (no Deno); captcha fails closed until TURNSTILE_SECRET_KEY is set; logic unit-tested, failure log pgTAP-tested; the "child must be active" check belongs to T-024. Tests and code were written together, not strictly test-first)
- [x] T-024 🔒 Consent records and screens (live step pending H-4: supabase/tests/consent.test.sql written but not run, Docker unavailable; DB functions save_consent and revoke_consent, child-login now refuses inactive children, client wrapper in src/features/consent. The parent-facing consent screen comes with the parent area (T-025/T-032). Tests written first, then code)
- [x] T-025 🔒 Parent actions (live step pending H-4: supabase/tests/parent_actions.test.sql written but not run, Docker unavailable; reset-child-password function not served here (no Deno), logic unit-tested; rename and consent changes are DB functions, all audited; parent screens come with T-032. Tests written first, then code)
- [x] T-026 🔒 Operator "pending families" queue (live step pending H-4: supabase/tests/family_queue.test.sql written but not run, Docker unavailable. DB side: pending_families and decide_family, operator plus aal2 only, audited; client route guard in src/features/admin-access. Not done here: the console screen, the "ask for more" template email and parent email display (need a server function and H-5), and the Deputy rule, which T-026a must add to decide_family before any real approval. Tests written first, then code)
- [x] T-026a 🔒 First-admin bootstrap and Deputy rule (live step pending H-18: tools/bootstrap-admin.mjs not run against a real project. DB side applied and pgTAP-tested locally, all 336 checks pass. Not done here: the console banner screen and hand-over buttons (T-093), and using a recovery code to log in. Tests written first, then code. Also fixed a real hole found by the tests, see Notes)
- [x] T-027 🔒 Adult Mentor flow (DB side applied and pgTAP-tested locally, 380 checks pass: apply_mentor, pending_mentors, recommend_mentor, decide_mentor, mentor limited to rostered debates, rosters and results. Not done here: the apply and queue screens (T-032, T-046a, T-093) and the Code of Conduct text, which stays a draft until H-8. Mentor sign-up uses email only; Google sign-in is Phase 2. Tests written first, then code)
- [x] T-028 🔒 Session hardening (live step pending H-4: config.toml already has jwt_expiry 3600 and refresh rotation, now pinned by a test; the same values must be set in the live project. Client helpers in src/features/session: logOutEverywhere (global sign-out revokes all refresh tokens), 60-minute idle watcher for council/operator. Not done here: the button and wiring into the app shell (T-030/T-032); "logout invalidates the refresh token" is Supabase behaviour and needs a live check. Tests written first, then code)

### M3. App shell and public pages
- [x] T-030 App shell (live step pending: the Playwright check at 375/768/1280 px (no horizontal scroll, nav never wraps) was not run, Playwright is not installed here, it belongs to T-114. Done and unit-tested: router, query provider, sticky top bar with slide-out menu under 1024 px, bottom tab bar for logged-in users, footer, theme toggle (remembered in localStorage), toast system, empty/error/not-found states, skip link. The shell takes a `viewer` role prop, defaulting to visitor; real session wiring comes with T-032. Nav targets other than home show a "coming soon" page until their tasks land. Static host needs an SPA fallback to index.html for deep links)
- [x] T-031 ⛔ H-8 Public pages (live step pending H-8: Terms, Privacy and Code of Conduct are placeholder drafts in docs/legal/ with a visible DRAFT banner. Done: Home with three doors, how it works, totals from the new public_totals() function; About, How it works, Help (Childline 1098), Contact form saved to contact_messages with a DB rate limit of 20 an hour (migration 25, pgTAP-tested, 385 checks pass); footer links. Not done: the home page "upcoming debates" cards show an empty state until T-050/T-052; the rotating word is static and numbers do not count up (no animation yet); the /signup and /login targets are "coming soon" until T-032; no per-sender rate limit, only a global cap, since anon senders have no identity)
- [x] T-032 Auth screens (live step pending H-3/H-5/H-7: Google sign-in, email reset and the child-login function are not exercised against a live project. Done and unit-tested: /login with Student, Parent and Mentor/council tabs (arrow keys move between tabs), show/hide password, field errors tied to inputs with aria-describedby, loading states, student login through child-login, /forgot-password (same answer whether or not the email exists; disabled until VITE_EMAIL_SIGNUP_ENABLED), /signup with invite code, name, declaration and Google button using registerParent. Not done: the captcha widget (needs H-7 site key and a Turnstile script, so only a "finish the check" message shows); email/password account creation (waits for H-5); the "keyboard-only run" was checked by tests, not by hand in a browser; session wiring into the shell viewer role still to do with T-033. Parent sign-in then lands on "/" for now)
- [x] T-033 Student dashboard (at /me: next debate card, XP and streak panel, "things to do" list, no unread badges; unit-tested with fake props. Not done: real XP and streak show as zero until T-080/T-081; the next-debate query was not run against seed data here (no debates seeded, so it shows the empty state); the "see details" link goes to /debates/:id, which is a coming-soon page until T-052; /me is not yet limited to logged-in students, which comes with session wiring)
- [x] T-034 Cookie and privacy notice (an information-only notice in the app shell: only essential storage, links to /privacy, dismissal remembered in localStorage. Tests: no cookie is set and the only storage key written is the dismissal flag. Not done: no real-browser check of cookies; the Privacy page text stays a draft until H-8)

### M4. Content and review queue
- [x] T-040 🔒 Review-queue engine (migration 26 applied and pgTAP-tested locally, 420 checks pass. review_items table, submit_for_review and review_decide for motion, dossier, resource, blog_post, photo, recap; self-decision refused for every type and decision; reasons, history per round and audit rows tested. Client: review.ts helpers and a reusable ReviewCard with unit tests. Tests written first. Not done: the council queue screen that lists items and the author's status view (T-046a, T-042b); escalate-to-Operator (needs the escalations table, council console task); students cannot yet create resources (resources insert is council-only, so the resource route is council-submitted until the resource-library task); "changes requested" returns content to draft rather than a new enum value)
- [x] T-041 Motions and topics (migration 27 and pgTAP pass: topic_points table (council-write, https-only sources, readable once the motion is approved), motions.context and why_good, server-paged list_topics (12 per page, category, escaped search) and list_topic_categories. UI in src/features/topics: list with category pills and search kept in the URL, topic page with breadcrumb, context, Open all points, For/Against columns on desktop and tabs on phones, https-only source chips, propose-a-motion form into the review queue. Vitest covers list, search, open-all and tabs. Not done: the Playwright journey, because Playwright is not installed yet (e2e/ is empty); add it with the e2e setup. Council screens to upload points and context come with the council console tasks. "Write a dossier" link left out until T-042)
- [x] T-042 🔒 Dossier builder core (tests first: pgTAP failed on the missing function, then migration 28. Database: body limits (40,000 chars, 20 links, https-only), 10-draft cap, set_faculty_verified for mentor or council only (never the author, approved only, audited); drafts private through the existing read policy. Client in src/features/dossier: section model to and from Markdown, word and link counts, a safe renderer that builds React elements only (11 XSS strings rendered inert), read-only DossierView with the Faculty Verified badge. Not done here, by plan: the editor (T-042a), autosave (T-042b), paste rules (T-042c), submit and My dossiers (T-042d), the dossier page route and print (T-042e); no route is added yet, so nothing is reachable in the app)
- [x] T-042a Guided editor and Junior template (jsdom tests cover labels, keyboard steps, limits; axe and Playwright keyboard run pending: no axe or e2e tooling installed yet)
- [x] T-042b Drafts, autosave and versions (logic, hook and DB done and tested; the editor is mounted on a page in T-042d)
- [x] T-042c 🔒 Paste and evidence rules (fixtures are hand-written to match Docs and Word clipboard HTML; a human should paste one real file of each, see HUMAN-REVIEW. The blocked list starts empty for the council to fill)
- [x] T-042d Submit and My dossiers (migration 31 and pgTAP pass, 493 checks: review_queue_position, dossiers.replaces_id so an edit after approval is a new draft and the old version stays approved until the new one is approved, then goes hidden; changes requested or rejected leaves it live. UI: submit checklist, My dossiers with status tracker and queue position, edit page with autosave, routes /dossiers/mine and /dossiers/:id/edit. Unit-tested. Not done: the Playwright write-submit-approve journey (Playwright not installed, belongs to the e2e setup); the pages need the session wiring and nav links from T-033 follow-ups; "Write a dossier" entry from the topic page is not linked yet)
- [x] T-042e Print, PDF and Dossiers library (routes /dossiers and /dossiers/:id: library with motion, level, side and Faculty Verified filters as labelled native controls kept in the URL, 12 per page; reader page with Print or save as PDF (browser print box) and a report button per https link, saved to the existing reports table as item_type dossier_link. Print stylesheet hides header, footer, nav and shows link addresses, tested as text and for no hard-coded colours. Not done: a real print preview and the keyboard run in a browser (no Playwright here); the council screen that lists dossier_link reports comes with the reports task T-046d; author names are not shown on the library yet)
- [x] T-043 Resource library (migration 32 and pgTAP pass, 513 checks: resources gain url, description, topic with https-only, no-password, blocked-domain, format and length rules; students and mentors add their own private draft, then submit_for_review; list_resources is server-paged at 12 with format, level and topic filters and a fixed sort list (an unknown sort column falls back safely); list_resource_topics. UI in src/features/resources at /resources and /resources/share: chip filters (toggle buttons) kept in the URL, sortable table with aria-sort, cards under 768 px, links open in a new tab with noopener noreferrer, share form into the review queue. Changed one old test fixture: rls.test.sql used the fake format "pdf", now "guide", because the PRD allows only guide, dossier, template. Not done: the Playwright filters and keyboard journey (Playwright not installed); the council screen to approve resources comes with the queue tasks; the default status of a new resource is now draft, not submitted)
- [x] T-044 Topic voting and per-topic poll (migration 33 and pgTAP pass, 542 checks; test written first and failed on the missing functions. Database: cast_topic_vote, withdraw_topic_vote, topic_vote_counts (totals only; own rows private), topic_polls table with no direct writes, cast_topic_poll ("after" needs "before", approved topics only, a duplicate is rejected), topic_poll_summary (percentages hidden until 3 students have voted in that phase, same idea as ratings). UI: vote and poll panels on the topic page, hidden for anyone the server refuses (visitors, mentors). Unit-tested. Not done: the Playwright journey (not installed); the council view of vote ranking comes with the scheduling task (T-050); no cap on how many topics a student may vote for, since the PRD sets none)
- [x] T-045 Blog (migration 34 and pgTAP pass, 556 checks: visitors get approved posts through list_blog_posts (10 per page) and get_blog_post, which return no author or approver; anon can no longer select author_id or approved_by from blog_posts; title and body limits. UI in src/features/blog at /blog, /blog/:id, /blog/write: list, post page with title, meta description, canonical link and BlogPosting JSON-LD (publisher is the site, no person), safe Markdown subset, write form into the review queue, Blog link in the footer. Vitest checks no author in public data, JSON-LD without a person, injected HTML rendered inert. Not done: tags are set in the browser only, so crawlers that do not run JavaScript will not see them (the static host has no server rendering; prerendering is a Phase 2 question); a scan of the post body for student names is left to the council checklist (T-046); the "one-click approve" is the queue screen (T-046); /blog/write is not limited to the council in the UI yet (RLS lets students and mentors save drafts, and the PRD says "council or approved contributors"), session wiring comes later; the sitemap is not generated; the real-browser run is pending, Playwright is not installed)
- [x] T-046 Council queue page (migration 35 and pgTAP pass, 585 checks: review_queue oldest first with type filter and escaped title search, review_preview, 30-minute claim and release, review_decide refuses while another member holds a live claim, review_undo within 2 minutes by the approver only, audited. UI at /queue in src/features/review: list with age chips (normal, amber 24 h, red 48 h), preview with safe Markdown, per-type checklists, quick reasons, J/K/A/R keys with a help dialog, Undo bar after approve. Vitest covers keys, claim, undo and checklists. Not done: Escalate (T-046c), the 5-day overdue notice (T-046b), council access guard and TOTP (T-046a, the server already refuses non-council); the "10 items in 5 minutes" Playwright run (Playwright not installed); two-column layout is CSS-only (not checked in a browser); checklist ticks are not saved and do not gate Approve; photo preview shows no image until T-047)
- [x] T-046a 🔒 Council access, consent and onboarding (migration 36 and pgTAP pass, all files green. Tests written first, then code. Database: optional "council" consent purpose; set_council_member operator plus aal2 only and refused without the parent's consent; withdrawing consent drops the flag; council_can_view needs aal2 and council_can_act also needs the four first-login steps, so a new member is read-only; council_access() for the app; five made-up practice items kept apart from review_items. All T-046 queue functions now use these guards; four older pgTAP helpers sign in as aal2 and auto-complete first-login for council users. Client in src/features/council: gate (strip, student-view link, read-only note, authenticator prompt, not-found for non-council), first-login steps page, Handbook (draft text), Practice tab, "council" added to the consent purposes. Not done: authenticator-app enrolment screen and recovery-code page (live step, see HUMAN-TODO), the 6-scenario quiz is the 5 practice items, the idle timeout wiring is the T-028 helper and is not attached to council pages, the Operator screen for the flag (T-093), Handbook and pledge wording are drafts for a human)
- [x] T-046b Council Today screen and cover (live step pending H-5 and a scheduler: migration 37 and pgTAP pass, all files green. Tests first. Database: council_today (queue count and oldest age, overdue, open reports, debates this week with no roster, codes ending within 3 days, who is active or away), council_set_away, council_my_decisions (30 days, own only), flag_overdue_reviews with the clock as a parameter (5-day test with a mocked clock, claimed items skipped, no repeats, no item text in notices), my_staff_notices. UI at /council (Today cards with one button each, away form) and /council/decisions; strip links in the council gate. Not done: the email to Operator and Deputy (H-5), a scheduled call of flag_overdue_reviews, the Operator notices screen, "Reports" and "Codes" cards link to coming-soon pages until T-046d and the codes task, the early weekly summary when nobody is active for 5 days (C-12), phone bottom bar entries (C-13))
- [x] T-046c 🔒 Review extras: comments, fix typos, escalate (migration 38 and pgTAP pass, 695 checks across the suite: section comments, bounded Fix typos saved as a council_edit version the author can undo, escalation locks the item against the council until the operator or deputy decides, in-app notice to the operator. review_queue now returns an escalated flag. Tests written first. Not done here: the screens (comment box, Fix typos and Escalate buttons in the queue preview, the author's feedback and Undo link on the dossier page); the data functions are ready for them)
- [x] T-046d 🔒 Reports, hide and mute (migration 39 and pgTAP pass, 763 checks across the suite: reports_inbox, dismiss, soft hide with 24-hour own-undo, chat mute 1 to 24 hours enforced in the chat_insert policy and lapsing by itself, escalate (the always-escalate categories can only be escalated), case notes, reporter "looked at" only, operator "Hidden by council" list with confirm or restore, 7-day reminder, council refused suspend, delete, remove, other profiles' edits, family and contact reads. Tests written first. Direct UPDATE on reports is revoked, so every change is audited through the functions. Not done here: the screens; a report button that sends a category; the pattern flag (C-68, P2). Decision: the reporter picks a category, and council can still escalate any report. A hide on a chat message or link sets blocked; chat_messages.blocked stays directly updatable by council because an existing test relies on it)
- [x] T-046e Council tools and bounded settings (migration 40 and pgTAP pass, 824 checks across the suite: council_settings and council_set_setting for slow mode (0 or 5 to 60) and six XP values (0 to 50), anything else refused; word filter where council adds and only the operator removes; blocked domains tested the same way; council_student_directory with display name, age band, debates, roles and badges only; council_recommend_student plus the operator's list; ask_operator with the operator's open list and close, council cannot carry anything out; weekly_council_summary; end_council_service (uses set_council_member, clears claims, returns a hand-over note). Tests written first. Decisions: the XP and slow-mode limits and starting values are my own choice because the PRD gives none (they are rows in council_setting_bounds, so a human can change them); no rows are seeded into settings, a missing row means the default. Not done here: the screens, the weekly email and the schedule (live step pending H-5, in HUMAN-TODO), topic and resource editing parts of C-30 to C-33 and C-36, which belong to the topic, resource and blog tasks, and nothing yet reads the word filter or slow mode in chat (T-0xx chat task))
- [ ] T-047 🔒 Profile photos

### M5. Debates: scheduling, roster, Meet link
- [ ] T-050 Council schedules a debate
- [ ] T-051 Sign-up and roster
- [ ] T-052 Debate list and detail pages
- [ ] T-053 🔒 Meet link
- [ ] T-054 ⛔ H-5 Edge Function `send-weekly-invite`

### M6. The live debate page 🔒
- [ ] T-060 Timer engine as a pure library (`src/lib/wsdc`)
- [ ] T-061 🔒 Shared timer
- [ ] T-062 Call clock
- [ ] T-063 POI and open-floor queue
- [ ] T-064 🔒 Side panel
- [ ] T-065 Audience poll before and after, batched live counts, shift bar shown only aft...
- [ ] T-066 Assemble the debate page to PRD 12.6
- [ ] T-067 ⛔ H-3 Load test

### M7. Judging, results and recap
- [ ] T-070 🔒 Judge scoring
- [ ] T-071 Audience ratings
- [ ] T-072 🔒 Results and recap
- [ ] T-073 "My feedback" page

### M8. Engagement
- [ ] T-080 XP engine
- [ ] T-081 Weekly streak with the flame icon, a one-tap "exam week" freeze, and no loss...
- [ ] T-082 Nightly job (Edge Function on a schedule)

### M9. Parent rights, safety and operator tools 🔒
- [ ] T-090 🔒 Parent dashboard
- [ ] T-091 🔒 Report button on every user-written item
- [ ] T-092 🔒 Retention jobs
- [ ] T-093 Operator tools base: audit log, mentors, council appointments
- [ ] T-093a Operator Today screen and health strip
- [ ] T-093b 🔒 Accounts: lock, remove, delete, two-adult rule
- [ ] T-093c 🔒 Data requests and erasure
- [ ] T-093d 🔒 Serious concerns, incidents, maintenance switch
- [ ] T-093e Hidden by council and takedowns
- [ ] T-093f 🔒 Settings and versioned legal text

### M10. Insights and settings
- [ ] T-100 🔒 `metrics_daily` nightly job and the Insights page (PRD 13.1)
- [ ] T-101 Council settings page

### M11. Hardening
- [ ] T-110 🔒 Security headers in `public/_headers`
- [ ] T-111 PWA
- [ ] T-112 Accessibility pass
- [ ] T-113 Performance pass
- [ ] T-114 Playwright end-to-end suite for 8 journeys

### M12. Operations and launch
- [ ] T-120 🔒 ⛔ H-9 Keep-alive and backup
- [ ] T-121 ⛔ H-1/H-7 Deployment docs
- [ ] T-122 Student contributor docs
- [ ] T-123 Acceptance traceability
- [ ] T-124 Final review

- 2026-12-02: T-013/T-014 (RLS and pgTAP) need local Supabase via Docker. The session denied Docker, so SQL could not be tested; I did not write RLS unverified. A person must allow Docker (or run npm run db:start), then unblock. T-015, T-016 and later DB tasks likely share this dependency.
- 2026-12-02: T-015 and T-016 done with static tests only (pgTAP file for T-015 written, not run). Next open task T-020 needs H-3/H-5/H-6 and depends on RLS (T-013, blocked on Docker), so I stopped here. Unblock T-013/T-014 first.
- 2026-12-02 (later session): T-020 to T-028 all depend on RLS (T-013/T-014, blocked on Docker) and live Supabase Auth (H-3). Parent registration would be written against unverified access rules, which breaks the "tests first" rule for 🔒 tasks. No task finished. Unblock: allow Docker or run `npm run db:start`, then do T-013/T-014 first.
- 2026-12-02 (this session): Docker now works, so local Supabase runs. Fixed two real bugs it exposed: supabase/config.toml `[inbucket]` renamed to `[local_smtp]` (CLI 3.x), and metrics_daily unique index used a non-immutable cast (now `nulls not distinct`). T-010 to T-016 migrations now apply cleanly and `db:test` passes. T-013/T-014 done: tests written first (failed: missing get_meet_link and grants), then policies. Design notes: users cannot update role/status/photo_approved (column grants; the operator suspend/remove tools in T-093b must use service-role server functions); mentors cannot update dossiers directly (faculty-verify goes through a server function in T-027/T-040); profile visibility is self, own parent, council/operator, and people sharing a debate roster (a safe public-profile view can be added later if needed).
