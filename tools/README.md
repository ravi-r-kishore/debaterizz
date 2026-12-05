# tools/

Small Node scripts that help build, check and run DebateRizz. None of them run inside the app. Each `*-lib.mjs` file holds pure logic with no file or network access, so it can be tested; the matching command file does the file and network work. Every tool has a `*.test.mjs` next to it, run by `npm run check`.

| File | What it does | Who runs it |
|---|---|---|
| `run-guards.mjs` (+ `guards-lib.mjs`, `headers-lib.mjs`, `perf-lib.mjs`) | The build guards: secrets, service key in the bundle, security headers, inline scripts, raw HTML, alt text, outside resources, size budgets | `npm run guards`, part of `npm run check` |
| `sw-stamp.mjs` | Gives the service worker a per-build cache name | `vite.config.ts`, during the build |
| `check-env.mjs` | Checks a computer is ready to build (Node version and so on) | You, once, during setup |
| `make-icons.mjs` | Draws the app icons as PNG files | A person, when the icons change |
| `backup.mjs` (+ `backup-lib.mjs`) | Encrypted database backup and restore | The Operator or Deputy only (`docs/runbooks/restore.md`) |
| `bootstrap-admin.mjs` (+ `bootstrap-admin-lib.mjs`) | Creates the first Operator and Deputy accounts. Already run on dev and refuses to run again | An adult, once per project |
| `autobuild.mjs` (+ `autobuild-settings.json`) | Runs Claude Code task by task from `PROGRESS.md`, and resumes after usage limits | The owner (see `README.md`) |

Other `*.test.mjs` files here check the repository itself: migrations read as text, workflow files, `supabase/config.toml`, the PWA files, SEO files and the "Current state" section of `CLAUDE.md`.

Never put a key or password in a tool or its arguments in a commit. Tools that need the service-role key read it from your terminal's environment only.
