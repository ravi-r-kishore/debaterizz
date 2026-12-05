# supabase/

The database and server side of DebateRizz. Start with [`docs/guide/DATABASE.md`](../docs/guide/DATABASE.md).

| Path | What |
|---|---|
| `migrations/` | The database, one numbered SQL file per change, run in order. Each file starts with a comment that says what it adds and why. Never edit a merged migration: add a new one |
| `tests/` | pgTAP permission tests, one file per area (`npm run db:test`, needs Docker) |
| `functions/` | Edge Functions. Each folder's `index.ts` is a thin Deno wrapper; the logic and its tests are in `functions/_shared/`. See [`docs/guide/EDGE-FUNCTIONS.md`](../docs/guide/EDGE-FUNCTIONS.md) |
| `seed.sql` | Fake people and content for local development only. Never loaded on a live project |
| `config.toml` | Settings for the local Supabase started by `npm run db:start` |

Table by table: [`docs/guide/DATA-MODEL.md`](../docs/guide/DATA-MODEL.md). Applying migrations or deploying functions to a live project is a human step (`docs/runbooks/deploy.md`).
