# Contributing to DebateRizz

DebateRizz is a free debating portal run by students, for students in Grades 6 to 12. Everyone who uses it is under 18, so **child safety and privacy come before every feature**. Thank you for helping.

## Before you start
1. Read `docs/ARCHITECTURE.md` (10 minutes) and skim `docs/GLOSSARY.md`. Then open the developer guide, [`docs/guide/README.md`](docs/guide/README.md): it has a reading order by experience and a worked example of a first change.
2. Read the "Hard rules" in `CLAUDE.md`. They apply to people as well as to the AI tool.
3. Ask the Operator or Deputy before you start. They will give you a task from `PROGRESS.md`.

## The rules that matter most
- **No real children's data, ever.** Use only the fake seed data (`supabase/seed.sql`). Never copy data from the live site.
- **No secrets in the repo.** No keys, passwords, tokens or `.env` files (only `.env.example`). You will not be given the live keys.
- **No live systems.** Don't run `supabase link`, `supabase db push` or deploy commands, and don't push to `main`. The Operator or Deputy does that.
- **No trackers or paid services.** No analytics, ads, third-party fonts, CDN scripts or social buttons. Everything is self-hosted and free.
- **No private messages, follows or friends.** Children never talk to each other privately, and there is no unmoderated public text.
- **Safe by default.** Every table has row-level security with default deny. Photos, chat and leaderboards are off until a parent turns them on.
- **Don't weaken a check to make it pass.** If a test or lint rule seems wrong, say so in the pull request. Don't delete or skip it.

## Set up
See [`docs/guide/LOCAL-SETUP.md`](docs/guide/LOCAL-SETUP.md) (step by step) or `docs/runbooks/dev-setup.md` (short). In short: Node 22, Docker Desktop, then `npm install`, `npm run db:start`, `npm run db:reset`, `npm run dev`.

## How to work
1. Take one task. Make a branch from `main`.
2. For anything marked 🔒 (security-critical), **write the tests first**, watch them fail for the right reason, then write the code. Add each security-critical file you touch to `docs/HUMAN-REVIEW.md`.
3. Run `npm run check` (lint, types, tests, build, guards). For database changes also run `npm run db:test`.
4. Commit with the message `T-0xx: short summary` and tick the task in `PROGRESS.md` in the same commit.
5. Open a pull request. A second person reads it. Anything touching accounts, consent, chat, photos or permissions needs the Operator or Deputy to review.

## Browser checks
- One time only: `npx playwright install chromium` (downloads a browser, about 150 MB).
- `npm run e2e` starts the dev server with fake public values and runs the Playwright tests in `e2e/`.
- `npm run lighthouse` builds the site and runs Lighthouse CI on it (needs Chrome). It fails below 85 for performance or 90 for accessibility. Reports go to `.lighthouseci/` (not committed).

## Style
- TypeScript strict. Small files. One feature per folder under `src/features/`.
- Plain, friendly words for ages 11 to 18. Sentence case. No shaming copy (not "You lost your streak").
- Colours, sizes and motion come from the design tokens in `docs/PRD.md` section 12. Never hard-code a colour.
- Every user-visible string sits in one place per feature, so Hindi or Telugu can be added later.
- Anything the PRD marks CONFIRM is a **setting** with the PRD's default, not a fixed value in code.

## Legal text
Privacy notice, Code of Conduct and consent text stay clearly marked as drafts until a lawyer has reviewed them. Do not write or "improve" legal wording yourself.

## If you find a safety problem
If you see something that could put a child at risk (a data leak, a way to contact a child privately, a missing permission check), **don't post it in public**. Tell the Operator or Deputy straight away. Then follow `docs/runbooks/INCIDENT.md`.

## Where to read next
`docs/PRD.md` (what we build), `docs/BUILD-PLAN.md` (the tasks), `docs/COUNCIL-CONSOLE.md` and `docs/OPERATOR-CONSOLE.md` (what the adults and the council can do), `docs/runbooks/` (what to do when something goes wrong).
