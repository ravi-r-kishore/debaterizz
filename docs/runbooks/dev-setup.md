# Dev setup

Short version. For a step-by-step walk-through with local addresses and common problems, see [`docs/guide/LOCAL-SETUP.md`](../guide/LOCAL-SETUP.md).

## Local database (preferred, needs Docker)
1. Install Docker Desktop (virtualisation on in the BIOS; WSL2 on Windows). HUMAN-TODO H-4.
2. `npm run db:start` starts local Supabase. `npm run db:reset` reloads migrations and `supabase/seed.sql`. `npm run db:test` runs pgTAP tests in `supabase/tests`. `npm run db:types` generates `src/lib/database.types.ts` (not committed yet).
3. Local email goes to Inbucket at http://localhost:54324. Nothing real is sent.

Auth settings in `supabase/config.toml`: email confirmation on, sign-ups on, access token 3600 s, refresh-token rotation on.

## Fallback without Docker
Create a separate **hosted dev project** named `debaterizz-dev` (never the live one). Use only fake seed data. Put its URL and anon key in `.env.local`. Apply migrations by pasting them into the SQL editor in order. Do not use `supabase link` from automated sessions.

## Rules
- Never put real children's data in any database you use for development.
- Never commit `.env` files other than `.env.example`.
