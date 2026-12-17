# DebateRizz decisions log

Interview held 2 Dec 2026. "You said" is Kashvi's answer. "Result" is what went into PRD v2. Feature-by-feature decisions for the 125 sheet rows are in `02-Research/FEATURE-DECISIONS.md`.

## A. Answers from the interview

| # | Question | You said | Result in PRD v2 |
|---|---|---|---|
| 1 | Where is the earlier work? How should live video work? | Earlier work is in `Documents\Projects\Debate portal`. Video: "Link to Meet/Zoom". | v1 PRD used as baseline (backed up). No built-in video. Section 3, 10. |
| 2 | Which call tool? | "Research and suggest." | Google Meet. Zoom free caps at 40 min and needs 16+ account age. Teams free is 60 min but needs Microsoft accounts. Jitsi public caps at 95 min and needs a login to create a room. Meet's 60-min cap is handled by presets and a call clock. |
| 2b | Accounts for hosts? | "Only personal accounts." | Personal Gmail hosts. 60-min cap, 100 participants. Hosts should be adults or older students. |
| 3 | Debate length? | "About 60 minutes." | Standard preset: 5 min speeches, 3 min replies (section 3.2). |
| 4 | Full-length WSDC? | "Keep it open for later." | Phase 2: two linked calls. |
| 5 | Name? | "DebateRizz" | Name kept. Domain deferred (free subdomain in Phase 1). |
| 6 | Who decides results? | "Judges plus audience." | Judges decide officially. Audience votes and rates (section 3.6). |
| 7 | How are seats given? | "Sign up, then admins pick." | Sign-up, then council assigns. |
| 8 | School involvement, teachers, child safety law | "Student-created and student-managed. Teachers may volunteer to judge but not guaranteed. Reason out the best way under Indian child safety laws." | Student-run, adult operator, parent-first consent, Adult Mentor accounts, no private messages (section 4). |
| 8b | Who is the adult operator? | "A parent of mine." | Adult Operator is a parent of the owner for the pilot. |
| 9 | Profile photos? | "Photos with parent consent." | Optional, separate consent, council-approved, never on leaderboards or in chat. |
| 10 | Who can propose motions? | "Anyone proposes, council approves." | `PENDING_REVIEW` queue (section 5.4). |
| 11 | Audience in Meet? | "In Meet, muted + portal chat." | Watchers and judges join muted. Chat and poll in the portal side panel. |
| 12 | How is the weekly topic chosen? | "Admins choose each week." | Council picks, informed by student votes (my addition). |
| 13 | Topic page content | "For/Against, Resource library, Poll." | Quiz and discussion questions parked. |
| 14 | Judging and tournaments | "Judge scoring + feedback, Tournaments in later phase." | Phase 1 scoring. Tournaments in Phase 3. |
| 15 | AI features | "Research on difficulty and recommend." | No AI in Phase 1. Human recaps. AI summary only in Phase 2 if a free tool exists. Meet's free plan has no transcripts. AI coach parked. |
| 16 | Hosting | "Recommend for a 2-year period before we decide to pay." | Supabase free plus Cloudflare Pages, reviewed at 2 years. Replaces AWS plan. |
| 17 | Pilot size | "Chirec debate club (50-150)." | Capacity planning in section 10.1. |
| 18 | Approvals | "You + seniors, 1 approver." | One council approver, never the author. |

## B. Corrections I made while working
1. **Consent method.** I first proposed email plus a mobile OTP. SMS is not free, so Phase 1 uses email verification, a stored declaration and an Operator spot-check. DigiLocker adult/age check comes before 13 May 2027 or before opening beyond the pilot.
2. **Ads.** I first said AdSense can't be switched off for kids' pages. AdSense has a child-directed setting that turns off personalised ads. DPDP still bans tracking and targeted ads for children, and Phase 1 has no ads anyway.
3. **Sheet fetch.** The first fetch returned 93 of 125 rows. Rows 90 to 125 came from a CSV export and their notes may be shortened. Header counts (Yes 75, No 33, Maybe 17) match.

## C. Contradictions in the sheet
| Rows | Conflict | My resolution |
|---|---|---|
| 7 vs 9 and 46 | Browse without login vs login and parent consent required | Login required (**CONFIRM**) |
| 58 vs 118 | Row 58 wants an admin dashboard for invite links or codes (Yes). Row 118 wants bulk invite links with a copy button (No). | Council issues single-use codes one at a time. Bulk links dropped. |
| 49 vs 111 | Row 49 daily streak (Maybe). Row 111 daily streak flame icon (Yes). | Weekly streak with the flame icon and no-guilt wording. |

## D. Defaults I chose (not your answers)
Protected-time length; judge score scale; streak freeze; leaderboard opt-out; operator 2-step login; CAPTCHA thresholds; retention periods; success targets; email service; subdomain. All are listed in PRD section 17.

## E. Added features (not in your sheet)
N1 parent dashboard and consent records, N2 review queue, N3 judge scoring, N4 human-written recap, N5 topic voting, N6 per-topic poll, N7 resource library, N8 Adult Mentor verification, N9 call clock, N10 report button, audit log, data export and deletion, N11 keep-alive and backups, N12 aggregate Insights page (analytics from our own database, no third-party tools).

## F. Open items
1. Name the Adult Operator in writing.
2. Lawyer review of consent flow.
3. Confirm Supabase region and cross-border storage under DPDP.
4. Check sheet rows 94 to 125 against the PRD notes.
5. Pick a free email service.
6. Decide the Code of Conduct wording with the council.

## 2 Dec 2026: council powers and dossier authoring
- **Q:** Who controls child accounts, and what can council members do?
- **A:** Only the parent login controls a child's account. Council members can mute and hide. Suspensions, removals and data requests stay with the Operator and Deputy. Detail in `COUNCIL-CONSOLE.md` (N13).
- **Q:** Is uploading dossiers friendly enough?
- **A:** Not specified before. PRD 5.3 now defines a guided builder with autosave, paste-from-Docs, versions, review comments and print (N14). File upload is parked to Phase 2.
- **Q:** Should the Operator and Deputy console be specified in detail?
- **A:** Yes. `OPERATOR-CONSOLE.md` covers first-admin setup, break-glass access, accounts, data requests, incidents, breach response, settings, legal text and two-person rules (N15).

## 4 Dec 2026: neon dark redesign

| # | Question | You said | Result |
|---|---|---|---|
| R1 | Visual direction for teens 13 to 17? | "Follow neon.com as the guide", dark theme only, neon red and gold instead of blue and green, soft glow (not more), stylised 3D-toy images made by me with Nano Banana 2. | `docs/design/README.md` is the design authority. PRD section 12 carries an amendment. Light theme, toggle, Prop blue, Opp orange and XP amber are removed. Glow, hero images and generated art are allowed; stock photos and gradient text are not. |
| R2 | Alt text and a dark overlay behind text on images? | Not required as conditions. | Decorative art uses `alt=""`. An overlay is optional. |
| R3 | When is the rebuild done? | Design first, then rebuild with no rework. | Tasks T-160 to T-167 (M13b in `PROGRESS.md`) come before the remaining new screens, so new screens are built once in the new look. |

## 4 Dec 2026: JavaScript budget

| # | Question | You said | Result |
|---|---|---|---|
| R4 | T-163 (Home restyle) was 98 bytes over the 250 KB JavaScript budget and autobuild stopped. What now? | Raise the budget to 256 KB. | `JS_BUDGET_BYTES` is 256 * 1024 (262144 bytes) in `tools/guards-lib.mjs`; PRD 12.9 and the acceptance table say 256 KB. T-163, T-142d and T-143 are open again. CSS stays at 40 KB. Still far below Debatrix (about 400 KB). |
| R5 | The combined budget filled up again (about 2 KB left) with new screens still to build. | Split it. | First-load JavaScript stays at 256 KB (`JS_BUDGET_BYTES`, about 230 KB used). A second budget of 400 KB (`JS_TOTAL_BUDGET_BYTES`) covers all route chunks together. Both are checked by `npm run guards`. Only a human changes either number. |
| R6 | T-177: can the authenticator screens be skipped for testing? | Yes, test only. | Dev project only, off by default. `test_mfa_bypass()` is true only when settings row `test_mfa_bypass` is true AND the sign-in email ends in `@example.invalid` (sample accounts). Real council and operator accounts always need the authenticator. A guard test (`tools/mfa-bypass-guard.test.mjs`) fails if a migration widens it. |

## 4 Dec 2026: Edge Function CORS (T-180)

| # | Question | Result |
|---|---|---|
| R7 | Why did student login fail in the browser? | The preflight allowed too few headers (supabase-js sends `apikey` and `x-client-info`). All four browser-called functions now use `supabase/functions/_shared/cors.ts`: allow origin only if listed in `ALLOWED_ORIGIN` (comma list), `Vary: Origin`, no allow-origin header otherwise (never `*`), methods `POST, OPTIONS`. A guard test fails if a function writes its own CORS headers. |

## 4 Dec 2026: One badge list (T-183)

| # | Question | Result |
|---|---|---|
| R8 | /me listed First speech, Rebuttal and Streak; /me/badges listed Weekly Champion and Audience Favourite. Which is right? | PRD section 8 names Weekly Champion, Audience Favourite and (Phase 3) Tournament Champion, and the database `badges` table holds those. So the database list is the only list: `BadgeList` (src/features/engagement) renders it on /me and /me/badges, earned and "Not yet" shown the same way. The three hard-coded dashboard badges are gone. |
| R9 | Kashvi's review (2026-12-17): only 3 badges, and XP and badges looked like one thing. | Ravi chose 12 badges that need no win: First Mic, Full Bench, Reply Ready, Streak Starter, Iron Streak, Researcher, Archivist, Motion Maker, Fair Critic, Both Sides, Crowd Pick (was Audience Favourite) and Mentor's Nod. Weekly Champion is retired, which overrides PRD section 8. Rules are in migration 78 and `src/features/engagement/badgeCatalog.ts`. Locked badges are greyscale through CSS. |
| R10 | Open registration and Grades 5 to 12 (Ravi, 2026-12-17). | No invite code is needed to register (migration 77). Parent declaration, per-child consent and the Operator family check all stay. Grade 5 joins the junior band (5 to 8). |
