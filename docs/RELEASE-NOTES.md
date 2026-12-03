# DebateRizz release notes (build 1, NOT ready for real families)

**Status:** the automated build is finished as far as it can go without a person. Nothing has been deployed, no live service has been touched, and no real child's data exists anywhere. The legal pages are drafts.

## What was run at the end
| Check | Result |
|---|---|
| `npm run check` (lint, types, unit tests, build, guards) | Passes. First-load JS 152 KB, whole site 218 KB gzip, budget 250 KB |
| `npm run db:test` (pgTAP permission tests, local Supabase) | Passes: 57 files, 1826 checks |
| `npm run e2e` (Playwright) | **Not run.** There is no Playwright setup (T-114 is blocked) |
| `npm audit --audit-level=high` | Last run at T-110: 0 vulnerabilities. Run again before each release |
| Lighthouse (accessibility, performance, PWA install) | **Not run.** No browser or deployed preview here |

## What is built
Parent registration and consent, child login by username, parent dashboard library (export and delete), topics and voting, dossiers, debate scheduling, roster, live room with timer and chat, judge ballots and results, recaps, XP, badges, streaks and leaderboards (off by default), the council review queue and tools, the Operator and Deputy tools (accounts, hidden items, takedowns, data requests, settings, legal text, audit log), insights from our own counts, security headers, PWA, accessibility and performance passes, an encrypted backup tool, a keep-alive workflow, deployment and restore runbooks, and contributor docs. `docs/ACCEPTANCE-TRACEABILITY.md` maps each PRD section 14 criterion to a test.

## What is not done (build side)
- **T-114 end-to-end journeys (BLOCKED-AGENT).** Needs Playwright and browsers installed, and the missing screens built: parent dashboard export and delete, Report button and dialog, scheduler, roster, judge ballot, recap and results, invite-code screen.
- **T-067 load test (BLOCKED-HUMAN, H-3).** Needs the real dev Supabase project.
- **Missing screens** listed as "Not done here" in the T-022 to T-093 notes in `PROGRESS.md`.
- **Test gaps** (`docs/ACCEPTANCE-TRACEABILITY.md`): the 6-wrong-passwords 15-minute lock has no test; everything that needs a real browser; live Realtime timings.
- **Restore test** on a fresh database was not run (T-120).
- **Runbooks not yet followed on live accounts** (`docs/runbooks/deploy.md`) and docs not yet read for plain language by a student (T-122).

## Human gates still open (see `HUMAN-TODO.md`)
H-1 GitHub repo and branch protection; H-2 Cloudflare Pages; H-3 Supabase dev and prod projects; H-5 email sender; H-6 Google sign-in (optional); H-7 Turnstile keys; **H-8 legal text and lawyer review**; **H-9 backups, keep-alive and a real restore test**; H-10 name the Operator and Deputy; H-11 domain (later); H-12 school's OK; H-13 form the council; **H-14 security review of every file in `docs/HUMAN-REVIEW.md`**; H-15 decide the CONFIRM list; H-16 Meet test; **H-17 two dry-run debates**; **H-18 break-glass kit**; **H-19 lawyer questions**.

Per `README.md`, no real child's data goes in until H-8, H-9, H-14 and H-17 are done and `docs/HUMAN-REVIEW.md` is fully ticked.

## Unresolved CONFIRM items (settings with PRD defaults, so no code change is needed)
- Retention: 30 days for removed accounts, 90 days for takedown copies, 12 months for the audit log, chat 90 days, inactive accounts 12 months.
- Data-request deadlines (acknowledge in 2 days, finish in 30) and what proof of consent may be kept after erasure.
- POCSO reporting steps and breach notification route and timing (72 hours was assumed).
- Re-consent grace period (14 days).
- The CONFIRM list in PRD section 17 (H-15), and the incident record retention period.

## After deploy (live steps)
Narrow the Supabase wildcard in `public/_headers` to the real host and check the CSP in a browser; schedule `nightly-job`, the weekly invite, overdue-review and stale-hide calls; run the Lighthouse checks; follow `deploy.md` once and correct it.
