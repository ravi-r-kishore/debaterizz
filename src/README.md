# src/

The browser app (React, TypeScript, Vite). Start with [`docs/guide/FRONTEND.md`](../docs/guide/FRONTEND.md).

| Path | What |
|---|---|
| `main.tsx` | Entry point |
| `app/` | Every route (`App.tsx`) and the guards around them |
| `features/<name>/` | One folder per feature: `strings.ts` (words), a data file (`api.ts` or similar), views, a `pages.tsx`, and tests. [`docs/guide/FEATURE-MAP.md`](../docs/guide/FEATURE-MAP.md) lists them all |
| `components/` | The design kit (`ui/`), illustrations (`art/`) and the logo (`brand/`) |
| `lib/` | The Supabase client, environment checks and the WSDC timer rules |
| `styles/` | Design tokens and global CSS. Colours come only from `tokens.css` |

Every file starts with a short comment saying what it is for. Keep that true when you change a file.
