# Architecture overview

A plain-language map for new contributors. The requirements are in `docs/PRD.md`. For a deeper tour of the code (roles, review states, consent, data model, setup, testing), read the developer guide in [`docs/guide/`](guide/README.md).

## The big picture
```
Browser (React + Vite, static files)  --->  Cloudflare Pages (hosting, free)
        |
        | HTTPS (supabase-js, public key only)
        v
Supabase (free plan)
  - Postgres database with row-level security (RLS): the real gatekeeper
  - Auth: parents and adults by email; children by username through a server function
  - Realtime: live debate room and chat
  - Storage: approved photos only
  - Edge Functions: the few things that need a secret key
```
There is no server of our own. The browser talks to Supabase directly, and **RLS in the database decides what each person can read or write**. The app's screens hide things for friendliness; the database is what keeps them safe.

## Who is who
Child (student), Parent, Mentor, Council member (a student with extra powers over content only), Operator and Deputy (the two adults). A role is checked in the database, never only in the screen. See `docs/PRD.md` section 2 and the permission table in 2.3, and [`guide/ROLES-AND-PERMISSIONS.md`](guide/ROLES-AND-PERMISSIONS.md) for how the code enforces it.

## Folders
| Path | What is in it |
|---|---|
| `src/app/` | Routes (`App.tsx`), lazy loading, the sign-in and role guards, accessibility and route tests |
| `src/components/` | The design kit (`ui/`), illustrations (`art/`) and the logo (`brand/`) |
| `src/features/<name>/` | One folder per feature (auth, debate-room, chat, council, operator, dossier, reports, and so on). Screens, hooks, strings and tests together |
| `src/lib/` | The Supabase client (`supabase.ts`), environment checks (`env.ts`) and the WSDC timer rules (`wsdc/`). `npm run db:types` can generate database types here; none are committed yet |
| `src/styles/` | Design tokens and CSS. Colours come only from tokens |
| `supabase/migrations/` | The database, in order. Tables, RLS policies, functions, triggers |
| `supabase/tests/` | pgTAP tests that prove who can and cannot do what |
| `supabase/functions/` | Edge Functions: `child-login`, `create-child`, `reset-child-password`, `use-recovery-code`, `nightly-job`, `send-weekly-invite`. Their logic and tests are in `_shared/` |
| `supabase/seed.sql` | Fake people and data for development |
| `tools/` | Guards, backup and restore, admin bootstrap, header and PWA tests |
| `public/` | `_headers` (security headers), manifest, service worker, icons, fonts |
| `docs/` | Requirements, plans, runbooks, legal drafts, and the developer guide (`docs/guide/`) |
| `.github/workflows/` | CI (`npm run check` on every pull request), deploy, weekly keep-alive and the daily schedule for the two scheduled functions |

## Key design decisions
- **Children have no email.** They sign in with a username and password through `child-login`. The parent holds the email and controls the account.
- **The service-role key never reaches the browser.** Only Edge Functions use it. A build guard fails if it appears in the bundle.
- **Default deny.** A new table has RLS on and no policies, so nobody can read it until a policy and a pgTAP test say who can.
- **Settings, not constants.** Limits and retention periods live in the `settings` table with allowed ranges and a history.
- **Audit, without names.** Sensitive actions write to `audit_log` with ids, not names or contact details. The log can't be edited.
- **No tracking.** Counts on the public site come from our own database (`public_totals`).
- **Free tier first.** Bundle budgets, a weekly keep-alive and a backup tool keep us inside the free plans (`docs/FEASIBILITY.md`).

## How a change reaches the live site
1. A contributor opens a pull request. CI runs `npm run check`.
2. The Operator or Deputy reviews and merges.
3. A human applies migrations to the live Supabase project and deploys (`docs/runbooks/deploy.md`). Automated tools and contributors never do this.

## The checks (`npm run check`)
Lint (including accessibility rules), TypeScript, unit tests, build, then the guards: no secret-shaped strings, no service key in the bundle, security headers present, no inline scripts, bundle size budgets, no raw HTML injection. `npm run db:test` runs the permission tests against local Supabase.

## Go deeper
| Topic | Page |
|---|---|
| Roles, statuses, the database helpers and the route guards | [`guide/ROLES-AND-PERMISSIONS.md`](guide/ROLES-AND-PERMISSIONS.md) |
| How content moves from draft to published | [`guide/REVIEW-STATES.md`](guide/REVIEW-STATES.md) |
| Invite, parent sign-up, child account, consent, child login | [`guide/CONSENT-FLOW.md`](guide/CONSENT-FLOW.md) |
| Every table and enum | [`guide/DATA-MODEL.md`](guide/DATA-MODEL.md) |
| Screens, data loading, realtime, styling | [`guide/FRONTEND.md`](guide/FRONTEND.md) |
| Migrations, policies, server functions | [`guide/DATABASE.md`](guide/DATABASE.md) |
| The six Edge Functions | [`guide/EDGE-FUNCTIONS.md`](guide/EDGE-FUNCTIONS.md) |
| Running and writing tests | [`guide/TESTING.md`](guide/TESTING.md) |
| Which folder holds which feature | [`guide/FEATURE-MAP.md`](guide/FEATURE-MAP.md) |
