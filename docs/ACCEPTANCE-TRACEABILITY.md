# Acceptance traceability (PRD section 14)

How to read this: each row is one criterion from PRD section 14, in the PRD's order. "Test" names the file that covers it. Mapping was made by file name and by searching test names; individual assertions were not re-read line by line, so a reviewer (H-14) should open the file named for any row they rely on. Status: **Covered** (a test exercises the rule), **Partly** (the rule is tested at one layer only), **Gap** (no test, or the needed screen does not exist yet).

| # | Criterion | Test | Status |
|---|---|---|---|
| 1 | Child cannot log in until parent consent is saved | supabase/tests/child_login.test.sql, consent.test.sql | Covered (database and function; no browser run) |
| 2 | Council cannot approve own submission or see parent contact | supabase/tests/review_queue.test.sql, council_tools.test.sql, rls.test.sql | Covered |
| 3 | Student cannot read another student's scores | supabase/tests/rls.test.sql, judge_scoring.test.sql, my_feedback.test.sql | Covered |
| 4 | Debate link only to rostered users | supabase/tests/meet_link.test.sql, rls.test.sql | Covered |
| 5 | Blocked chat disappears within 2 seconds | supabase/tests/side_panel.test.sql; src/features/chat tests | Partly: delete broadcast tested, the 2-second timing is not measured on a live Realtime server |
| 6 | Judge scores hidden until the council publishes | supabase/tests/judge_scoring.test.sql, results_recap.test.sql | Covered |
| 7 | Audience ratings only after 3 raters | supabase/tests/audience_ratings.test.sql | Covered |
| 8 | Call clock warns at 50 and 55 minutes | src/features/timer/callClock.test.ts, supabase/tests/call_clock.test.sql | Covered (mocked clock) |
| 9 | Wrong password 3 times shows CAPTCHA, 6 times locks 15 minutes | supabase/functions/_shared/childLogin.test.ts (full 3 / 6 sequence, same text for unknown user), supabase/tests/child_login.test.sql (15-minute window), src/features/auth/authApi.test.ts (CAPTCHA flag) | Covered (T-146). Numbers 3, 6 and 15 are CONFIRM settings; they are constants in childLogin.ts, not yet editable settings |
| 10 | No ad or analytics script | tools/guards.test.mjs, tools/headers.test.mjs (npm run guards) | Covered |
| 11 | Parent can export and delete a child's data from the dashboard | supabase/tests/parent_dashboard.test.sql | Partly: database and client library only; the dashboard screen and a browser run do not exist yet |
| 12 | Lighthouse accessibility 90+, no horizontal scroll at 375 px | src/app/a11y.test.tsx (axe in jsdom) | Partly: e2e/criteria.spec.ts checks 10 public pages at 375 px (pass); Lighthouse ran on Home only (T-150); other pages not audited |
| 13 | Colour pairs meet WCAG AA in light and dark | src/styles/tokens.test.ts | Covered (token pairs) |
| 14 | Reduced motion: no animation, counters final | src/app/a11y.test.tsx (CSS rule present) | Covered for public pages: e2e/criteria.spec.ts runs Home with reduced motion and finds no running animation. Signed-in counters not browser-tested |
| 15 | No third-party font, script or tracker | tools/guards.test.mjs, tools/headers.test.mjs | Covered |
| 16 | Top bar collapses below 1024 px, one line | src/features/shell/shell.test.tsx (slide-out menu) | Covered: e2e/criteria.spec.ts at 1024 px, header under 100 px tall, no sideways scroll |
| 17 | Insights: no names, counts under 5 hidden, from metrics_daily only | supabase/tests/metrics_insights.test.sql; src/features/insights tests | Covered |
| 18 | First-load JS under 256 KB, CSS under 40 KB | tools/perf.test.mjs, npm run guards | Covered |
| 19 | Council can hide and mute (24 h max) but is denied account actions and parent contacts | supabase/tests/council_tools.test.sql, council_access.test.sql | Covered |
| 20 | Hides and mutes appear in the Operator's list; no acting on own item | supabase/tests/operator_hidden.test.sql, review_queue.test.sql | Covered |
| 21 | Council flag refused without parent's council consent | supabase/tests/council_access.test.sql, operator_base.test.sql | Covered |
| 22 | Dossier draft survives closing the browser; keyboard only | src/features/dossier tests, supabase/tests/dossier_submit.test.sql | Partly: saving tested; e2e only checks Tab reaches focusable items on Home; a keyboard-only debate page run needs a signed-in session (live Supabase) |
| 23 | Pasted Word or Docs passage keeps structure, removes scripts | src/features/dossier/paste.test.ts | Covered |
| 24 | Edited approved dossier unchanged for readers until approved | supabase/tests/dossier_versions.test.sql | Covered |
| 25 | Bootstrap refuses if an Operator exists; no family approved without a Deputy | tools/bootstrap-admin.test.mjs, supabase/tests/admin_bootstrap.test.sql | Covered |
| 26 | Delete, removal, takedown, legal text, parent email change need a second adult | supabase/tests/operator_accounts.test.sql, operator_hidden.test.sql, operator_settings_legal.test.sql | Covered |
| 27 | Family lookup without a reason is refused and logged | supabase/tests/operator_accounts.test.sql, audit_log.test.sql | Covered |
| 28 | Only a parent can change a child's password or consent; Operator and Deputy denied | supabase/tests/operator_accounts.test.sql, parent_actions.test.sql | Covered |
| 29 | After erasure only the minimal consent record remains | supabase/tests/operator_requests.test.sql | Covered |

## Untested or only partly tested (list for PROGRESS.md)
- Everything that needs a real browser: Lighthouse accessibility and performance, 375 px scroll, top-bar width, reduced-motion counters, real keyboard runs. T-114 (Playwright) is blocked, see PROGRESS.md.
- Live Realtime timing (chat removal in 2 seconds, timer agreement across browsers, private-channel send refusal).
- The parent dashboard screen for export and delete (library and database are tested).
- Login lockout numbers (row 9) are tested (T-146); only the CONFIRM decision on the numbers is open.
- Nothing has been run against live Supabase, Cloudflare or email.
