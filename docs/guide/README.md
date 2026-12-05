# DebateRizz developer guide

Start here if you want to understand or change the code. This guide explains **how the code works today**. It does not replace the planning documents:

- **What to build and why:** `docs/PRD.md` (requirements), `docs/COUNCIL-CONSOLE.md`, `docs/OPERATOR-CONSOLE.md`.
- **What is done and what is next:** `PROGRESS.md` and `docs/BUILD-PLAN.md`.
- **How the code is built:** this folder.

If this guide and the code disagree, the code is right. Please fix the guide in the same pull request.

## Reading order

| # | Page | Read it when | Time |
|---|---|---|---|
| 1 | [`../ARCHITECTURE.md`](../ARCHITECTURE.md) | First. The one-page picture of the whole system | 10 min |
| 2 | [`../GLOSSARY.md`](../GLOSSARY.md) | Any time a word is new (WSDC, POI, RLS, aal2...) | 5 min |
| 3 | [`LOCAL-SETUP.md`](LOCAL-SETUP.md) | Before you run anything | 30 min |
| 4 | [`ROLES-AND-PERMISSIONS.md`](ROLES-AND-PERMISSIONS.md) | Before you touch anything a user can see or change | 15 min |
| 5 | [`FRONTEND.md`](FRONTEND.md) | Before you change a screen | 15 min |
| 6 | [`DATABASE.md`](DATABASE.md) | Before you change a table, policy or database function | 20 min |
| 7 | [`DATA-MODEL.md`](DATA-MODEL.md) | When you need to know which table holds what | reference |
| 8 | [`REVIEW-STATES.md`](REVIEW-STATES.md) | Before you touch motions, dossiers, resources, blog posts, photos or recaps | 10 min |
| 9 | [`CONSENT-FLOW.md`](CONSENT-FLOW.md) | Before you touch sign-up, parents, children or anything with personal data | 15 min |
| 10 | [`EDGE-FUNCTIONS.md`](EDGE-FUNCTIONS.md) | Before you touch `supabase/functions/` | 10 min |
| 11 | [`TESTING.md`](TESTING.md) | Before your first pull request | 10 min |
| 12 | [`FEATURE-MAP.md`](FEATURE-MAP.md) | To find the folder, route and migration for a feature | reference |
| 13 | [`FIRST-CHANGE.md`](FIRST-CHANGE.md) | A worked example of a small change, end to end | 15 min |

Then read [`../../CONTRIBUTING.md`](../../CONTRIBUTING.md) for the rules on branches, commits and pull requests.

## Where to start by experience

**New to web development (often Grades 6 to 8).** Read pages 1, 2, 3 and 5. Pick a small screen task: a wording change in a `strings.ts` file, a layout fix, or a new test for an existing component. You do not need to touch the database. Ask a senior to pair with you for your first pull request.

**Some experience (often Grades 9 and 10).** Add pages 4, 7 and 11. Good tasks: a new view for data that already exists (the database function is already there; you build the screen), or more tests.

**Comfortable with SQL (often Grades 11 and 12, mentors).** Read everything. Database and Edge Function work is security-critical (marked 🔒 in `docs/BUILD-PLAN.md`): tests come first, and an adult reviews it before it goes live.

## The five ideas that explain most of the code

1. **The database is the gatekeeper.** The browser talks straight to Supabase with a public key. Row-level security (RLS) and database functions decide who can read or change what. Hiding a button in React is only for friendliness. See [`ROLES-AND-PERMISSIONS.md`](ROLES-AND-PERMISSIONS.md).
2. **Important changes go through one database function.** Approving a motion, saving consent or scoring a debate is a single `rpc(...)` call to a `security definer` function that checks everything and writes an audit row. See [`DATABASE.md`](DATABASE.md).
3. **Children have no email.** A child signs in with a username through the `child-login` Edge Function. The parent holds the email and gives consent. See [`CONSENT-FLOW.md`](CONSENT-FLOW.md).
4. **Everything students write is checked before others see it.** Motions, dossiers, resources, blog posts, photos and recaps all pass through one review queue. See [`REVIEW-STATES.md`](REVIEW-STATES.md).
5. **One folder per feature.** Each folder under `src/features/` holds its screens, its data calls, its words (`strings.ts`) and its tests. See [`FRONTEND.md`](FRONTEND.md).

## Keeping this guide true
- Update the page that describes what you changed, in the same pull request.
- Facts only, checked against the code. Name files by path so readers can open them.
- Never put keys, passwords, real names or real email addresses in a doc.
