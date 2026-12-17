# CLAUDE.md: DebateRizz

DebateRizz is a free, student-run WSDC debating portal for school students in Grades 5 to 12 (all under 18). Child safety and Indian privacy law (DPDP Act 2023) come before every other goal. Running cost must stay at zero.

## Start of every session (do this first, every time)
1. Run `git status`. If there are uncommitted changes from an interrupted session, read the diff, then either finish that task properly or revert it. Don't leave half-done work.
2. Read `PROGRESS.md`. Take the first open `- [ ]` task that isn't blocked.
3. Read that task's row in `docs/BUILD-PLAN.md`, and the PRD sections it points to (`docs/PRD.md`). Don't rely on memory of earlier sessions: the files are the memory.
4. Read "Current state (actuals)" below. If it disagrees with the repo (routes in `src/app/App.tsx`, files in `supabase/migrations/` and `supabase/functions/`, scripts in `package.json`), the repo is right: fix this section first and commit it.

## How to work
- **One task at a time.** Finish it, check it, commit it, tick it, then take the next. Do up to 3 tasks in a session, or stop earlier if the work is getting long. A fresh session is cheap; a half-finished task is not.
- **Checkpoint often.** Commit working states. If you are about to start something large (a migration set, a big component), commit first.
- **Done means:** the task's "Done when" is true, `npm run check` passes, security-critical tasks (🔒) have tests that were written first, **"Current state (actuals)" below is updated if the task changed anything it lists**, the work is committed with the message `T-0xx: short summary`, and the task is ticked in `PROGRESS.md` in the same commit.
- **Tests are the gate.** Don't tick a task on the strength of "it should work". Run it.
- **If a check keeps failing** after two honest attempts, stop trying new ideas. Write what you tried and the error under "Notes" in `PROGRESS.md`, mark the task `[!] BLOCKED-AGENT: reason`, commit, and move to the next task.
- **Context hygiene.** Re-read files instead of trusting recall. Keep tool output short (use `| tail -40`, `--silent`, test reporters that only print failures).
- The PRD wins over the plan. If they conflict, follow the PRD and note it in `PROGRESS.md`.
- Anything marked CONFIRM in the PRD becomes a **setting** with the PRD's default, so it can be changed without code changes.

## Hard rules (never break these)
1. **No real child data.** Development and tests use only fake seed data. Never create accounts, send email, or call any service with real people's details.
2. **No secrets in the repo.** Never read, print or edit `.env` or `.env.*` files (except `.env.example`). Never put a service-role key, SMTP password or API key in code, tests, docs or commit messages. The browser bundle must never contain a service-role key; a build test enforces this.
3. **Don't touch anything live.** Don't run `supabase link`, `supabase db push`, `supabase functions deploy`, `supabase secrets`, or any command with `--linked`. Don't `git push`. A human does those.
4. **No paid services, no trackers.** No ads, analytics, tag managers, social buttons, third-party fonts, CDN scripts, or session recording. Self-host everything. Aggregate counts come from our own database only (PRD 13.1).
5. **No private messages between users, ever.** No follow or friend features. No unmoderated public text.
6. **Child accounts have no email.** Children log in with a username and password through the server function. Parents hold the email.
7. **Safe defaults.** Row-level security on every table, default deny. Photos, chat and leaderboard visibility are off until the parent turns them on.
8. **Never invent legal text, keys, accounts or approvals.** Legal pages stay as clearly marked drafts until a human completes `HUMAN-TODO.md` item H-8.
9. **Don't weaken a check to make it pass.** Don't delete tests, loosen policies, lower budgets or skip lint rules. If a check is wrong, say so in `PROGRESS.md` and ask a human.
10. **Never use** `--dangerously-skip-permissions`, `rm -rf` outside `node_modules`, `.git` rewriting, or destructive database commands outside the local development database.

## Security-critical work (marked 🔒 in the plan)
- Write the tests first, run them, see them fail for the right reason, then write the code.
- Add each security-critical file you touch to `docs/HUMAN-REVIEW.md` (one line each: path and what to check). A person must read these before any real child's data is added.

## Human gates
Some steps need a person: creating accounts, keys, domains, legal text, restore tests on real services. These are listed in `HUMAN-TODO.md` as H-1 to H-15. Do all the parts you can without them (code, local tests, dev-mode stubs, docs). Tick the task with a note like `(live step pending H-5)` and put the live step in `HUMAN-TODO.md`. Only mark a task `[!] BLOCKED-HUMAN H-n` if nothing useful can be done without the item.

## Commands
```
npm run dev            start the app
npm run check          lint + typecheck + unit tests + build + guards (must pass before every commit)
npm run db:start       start local Supabase (needs Docker)  |  npm run db:reset  reload migrations and seed
npm run db:test        run pgTAP permission tests
npm run e2e            Playwright journeys
```

## Style
- TypeScript strict. Small files. One feature per folder under `src/features/`.
- Plain, friendly UI text for ages 11 to 18. Sentence case. No shaming copy ("You lost your streak").
- Follow `docs/design/README.md` (neon dark redesign, 2026-12-04) for colour, theme, imagery and glow, and `docs/PRD.md` section 12 for everything else (size, motion, contrast, touch targets). Where they disagree, `docs/design/README.md` wins. Use the tokens, never hard-coded colours.
- Every user-visible string is a plain string in one place per feature, so Hindi or Telugu can be added later.

## Current state (actuals)
Keep this section true. It records what exists now, not what is planned (plans live in `PROGRESS.md`). Facts only, checked against the repo before writing. Never put secrets, keys, passwords, real names or real email addresses here. Update it in the same commit as any task that changes routes, migrations, functions, settings names, commands, test counts or live steps. Change the date line each time.

_Last updated: 2026-12-17, through the redesign feedback round (home, nav, Badges and XP page, softer glow), T-187, T-186, T-185, T-184, T-183, T-182, T-181, T-180, T-179, T-178, T-177 and T-176 (written by hand from the repo; later sessions maintain it). The site is dark only (neon tokens, no theme toggle)._

**Live setup (set up by humans)**
- Site: https://debaterizz.pages.dev (Cloudflare Pages, built from GitHub `main` by Cloudflare; repo `ravi-r-kishore/debaterizz`, public). CI: `.github/workflows/deploy.yml` runs `npm run check`; the optional wrangler deploy step runs only if Cloudflare secrets exist.
- Dev Supabase project `debaterizz-dev` (ref `fjymrzfvllwiwiqpktsn`, Mumbai). No prod project yet.
- Dev database: migrations up to 76 applied; 77 (open registration, Grade 5) and 78 (the 12 badges, speech_marks) are in the repo and wait for a human `db push` (72 to 76 pushed by a human on 2026-12-05). The `use-recovery-code` function is not deployed yet: a human runs `supabase functions deploy use-recovery-code`; you must not.
- Edge functions in the repo: `child-login`, `create-child`, `reset-child-password`, `nightly-job`, `send-weekly-invite`, `use-recovery-code`. On 2026-12-03 five were deployed to dev (all except `use-recovery-code`).
- Function secret names set on dev (values are never in the repo): `SITE_URL`, `ALLOWED_ORIGIN`, `TURNSTILE_SECRET_KEY`, `SCHEDULER_SECRET`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`.
- Pages build variables: `NODE_VERSION`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_TURNSTILE_SITE_KEY`, `VITE_EMAIL_SIGNUP_ENABLED=true`. Local values live in `.env.local` (never read it).
- Auth on dev: email sign-up on with confirmation, authenticator (TOTP) on, Google sign-in on (Testing mode), Turnstile on. Microsoft (Azure) sign-in is coded but hidden until a human does HUMAN-TODO H-16 and sets `VITE_MICROSOFT_SIGNIN_ENABLED=true`. Registration is open (no invite code needed); `/signup` asks student or parent first.
- Admin seats: the Operator and Deputy accounts exist on dev, with authenticators enrolled and recovery codes held on paper by the humans. `tools/bootstrap-admin.mjs` has run and refuses to run again.
- Email: sender is a Gmail account over SMTP. Gmail-to-Gmail mail lands in spam (spike S1); retest due 2026-12-05.
- Scheduled jobs (`nightly-job`, `send-weekly-invite`) are scheduled by `.github/workflows/schedule.yml` (daily). It does nothing until a human adds the repo secrets `SCHEDULER_SECRET` and `SUPABASE_FUNCTIONS_URL`.

**Routes in `src/app/App.tsx`**
Public: `about`, `how-it-works`, `badges-and-xp`, `contact`, `help`, `terms`, `privacy`, `code-of-conduct`, `login`, `signup`, `set-password`, `forgot-password`. Signed in: `me`, `me/feedback`, `me/badges`, `leaderboard`, `invite`, `mentor/apply`, `blog` (`blog/write`, `blog/:id`), `topics` (`topics/propose`, `topics/mine`, `topics/:id`), `resources` (`resources/share`), `dossiers` (`dossiers/:id`, `dossiers/mine`, `dossiers/:id/edit`), `debates` (`debates/:id`), `insights`. Admin: `enrol-authenticator`, `verify-authenticator`, then behind the authenticator guard `queue`, `council` (`schedule`, `decisions`, `start`, `handbook`, `practice`, `settings`) and `operator` (`keys`, `access-log`, `mentors`, `requests`, `accounts`, `concerns`, `hidden`, `settings`, `legal`, `seats`). Role-only pages (`parent`, council pages, `operator/*`) also sit inside a `RequireRole` layout route (`src/app/RequireRole.tsx`) that shows a role message to other roles. Every "Signed in" and Admin route sits inside the `RequireSignIn` layout route (`src/app/RequireSignIn.tsx`): a visitor sees a "Log in to see this" prompt with `?next=` and the page never loads; `useViewer` reports `ready` so nobody is bounced before the session is known. Visitors do not see Debates and Topics in the nav; they see Home, About, How it works, and Badges and XP, plus Log in and Join buttons. Other paths show a "coming soon" page.

**Checks (last run 2026-12-04)**
- `npm run check` passes (2026-12-17): 124 test files, 1345 tests. The built service worker gets a per-build cache name (`tools/sw-stamp.mjs`, run by `vite.config.ts`); `public/` now has `robots.txt`, `sitemap.xml` and `favicon.ico`, and `npm run guards` checks them in `dist/`. `npm run e2e` (16 Playwright tests: smoke plus PRD criteria 12, 14, 16 on public pages; passes) and `npm run lighthouse` run locally after `npx playwright install chromium`. `vite.config.ts` gives tests fake public Supabase values so CI needs no `.env.local`.
- `npm run db:test` passes locally (2026-12-05): 61 files, 1888 checks (needs Docker). If `supabase start` asks for an image that does not exist after `supabase link`, delete the matching `supabase/.temp/*-version` file.
- Not run yet: signed-in Playwright journeys, Lighthouse on pages other than home, live Realtime timings (T-114).

**Not built yet (see `PROGRESS.md`)**
the visual design to PRD 12 (M13); many screens whose data layers exist (M14); browser checks and scheduled jobs (M15). Placeholder legal text stays a draft until H-8.

## Where things are
`docs/PRD.md` requirements, `docs/BUILD-PLAN.md` tasks, `docs/FEASIBILITY.md` why and risks, `docs/COUNCIL-CONSOLE.md` the council's screens and powers, `docs/OPERATOR-CONSOLE.md` the Operator and Deputy's tools and procedures, `docs/FEATURE-DECISIONS.md` the 125 sheet rows, `docs/DECISIONS.md` the owner's answers, `PROGRESS.md` status, `HUMAN-TODO.md` human steps. `docs/guide/` explains how the code works for contributors (roles, review states, consent, data model, feature map); when a task changes something a guide page describes, update that page in the same commit.

## Finishing
When no open tasks remain, run everything once more (`npm run check`, `npm run db:test`, `npm run e2e`), complete `docs/RELEASE-NOTES.md`, and stop. Say clearly which items are waiting on a human.
