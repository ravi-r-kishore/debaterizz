# Local setup, step by step

This is the long version of `docs/runbooks/dev-setup.md`. Follow it once on a new computer. It works on Windows, macOS and Linux.

## 1. Install the tools

| Tool | Why | Check it worked |
|---|---|---|
| **Node.js 22 LTS** | Runs the app, the tests and the build (`package.json` asks for Node 22 or newer) | `node -v` prints `v22...` |
| **Git** | Gets the code and tracks your changes | `git --version` |
| **Docker Desktop** | Runs a private copy of Supabase (database, login, storage) on your computer | `docker ps` runs without an error |
| **A code editor** | VS Code is a good free choice. Add the ESLint and Prettier extensions | |

On Windows, Docker needs WSL2 and virtualisation turned on in the BIOS (HUMAN-TODO H-4). If Docker is not possible on your computer, see "Without Docker" below.

You do **not** need to install the Supabase CLI. The `npm run db:*` scripts run it through `npx`.

## 2. Get the code

```
git clone https://github.com/ravi-r-kishore/debaterizz.git
cd debaterizz
npm install
```

`npm install` reads `package-lock.json` and downloads the exact library versions everyone else uses.

## 3. Start your local Supabase

```
npm run db:start     # first time: downloads the Supabase images, takes a few minutes
npm run db:reset     # builds the database from supabase/migrations/ and loads supabase/seed.sql
```

When `db:start` finishes it prints an **API URL** (`http://127.0.0.1:54321`) and an **anon key**. These are for your computer only and are safe to use locally.

Local addresses (from `supabase/config.toml`):

| What | Address |
|---|---|
| API (what the app talks to) | http://127.0.0.1:54321 |
| Database (for SQL tools) | port 54322 |
| Studio (a web view of your tables) | http://127.0.0.1:54323 |
| Inbucket (catches every email; nothing real is sent) | http://127.0.0.1:54324 |

Run `npm run db:reset` again any time you want a clean database, or after you pull new migrations.

## 4. Tell the app where Supabase is

Copy `.env.example` to `.env.local` and fill in the two values from step 3:

```
VITE_SUPABASE_URL=http://127.0.0.1:54321
VITE_SUPABASE_ANON_KEY=<the anon key db:start printed>
VITE_EMAIL_SIGNUP_ENABLED=false
```

`.env.local` is ignored by Git. Never commit it, and never put a **service-role** key in it: the browser must only ever have the public anon key (a build guard checks this).

## 5. Run the app

```
npm run dev
```

Open http://localhost:5173. The public pages work at once. To see signed-in pages you need an account:

- The fake people in `supabase/seed.sql` (Test Student 1, Test Parent 1, Test Council 1, Test Operator 1 and others) exist in your local database. They have **no password** in the seed file. Set one for your own local copy in Studio (Authentication, Users), or create a fresh account through `/signup`.
- Council and operator pages need an authenticator app (TOTP). For local testing, migration 74 has a switch that skips this for `@example.invalid` sample accounts only. How to turn it on is at the top of `supabase/migrations/20260101000074_test_mfa_bypass.sql`. Never turn it on anywhere real.
- Ask the Operator if you need the shared dev project's sample logins. They are never written in this repository.

## 6. Run the checks

```
npm run check        # lint, types, unit tests, build, guards (about 2 to 4 minutes)
npm run db:test      # database permission tests (needs step 3)
```

Both must pass before you open a pull request. See [`TESTING.md`](TESTING.md).

## Without Docker

You can still do all screen work: `npm run check` and `npm run dev` do not need Docker, and the unit tests use fake data. For signed-in pages, the Operator can give you the URL and anon key of the shared **dev** project (`debaterizz-dev`), which holds only fake data. You cannot run `npm run db:test` without Docker, so leave database changes to someone who can.

## Common problems

| You see | Try |
|---|---|
| `Invalid environment` or a blank page on `npm run dev` | `.env.local` is missing or a value is empty. Check step 4 and restart `npm run dev` |
| `db:start` says Docker is not running | Start Docker Desktop and wait until it says "running" |
| Port 54321 or 5173 already in use | Another copy is running. Stop it (`npx supabase stop`) or close the other terminal |
| A migration fails during `db:reset` | You probably pulled half a change. `git pull` again, then `npm run db:reset` |
| Tests pass for you but fail in CI | Run `npm ci` (clean install from the lock file), then `npm run check` again |
| Changes to `src/` do not show | Hard refresh (Ctrl+Shift+R). The service worker can cache old files |

## Never do these from your computer
`supabase link`, `supabase db push`, `supabase functions deploy`, `supabase secrets`, any command with `--linked`, or pushing to `main`. Those change the live site, and only the Operator or Deputy does them (`docs/runbooks/deploy.md`).
