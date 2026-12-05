# Frontend: how the screens are built

The app is a **single-page React app** built with Vite and written in TypeScript. Cloudflare Pages serves the built files. There is no server of our own: the browser talks to Supabase directly.

## Libraries you will meet

| Library | Used for | Where to learn |
|---|---|---|
| React 18 | Components and state | react.dev "Learn" section |
| TypeScript (strict) | Types for every value | typescriptlang.org handbook |
| React Router 7 | Pages and URLs (`src/app/App.tsx`) | reactrouter.com |
| TanStack Query | Loading data, caching, retry, refresh (`useQuery`, `useMutation`) | tanstack.com/query |
| supabase-js | Talking to the database, login and realtime | supabase.com/docs |
| Tailwind CSS | Styling with class names (`className="rounded-panel bg-surface p-6"`) | tailwindcss.com |
| Radix UI | Accessible dialogs, menus and tabs | radix-ui.com |
| zod | Checking environment values (`src/lib/env.ts`) | zod.dev |
| Vitest + Testing Library | Unit and component tests | vitest.dev, testing-library.com |

## Folder layout

```
src/
  main.tsx              starts React, loads the CSS, registers the service worker
  app/                  the route tree and the guards around it
    App.tsx             every route in one place (read this first)
    lazyPage.ts         loads a page's code only when it is first opened
    RequireSignIn.tsx   "Log in to see this" for visitors
    RequireRole.tsx     "This area is for ..." for the wrong role
    gatedRoutes.tsx     council pages wrapped in the council gate
  components/
    ui/                 the design kit: Button, Card, Chip, Dialog, Field, Tabs ... (import from 'components/ui')
    art/                generated illustrations and where they are used
    brand/              the logo
  features/<name>/      one folder per feature (see below)
  lib/
    supabase.ts         the one browser Supabase client (public anon key only)
    env.ts              checks the VITE_ settings at start-up
    wsdc/               the WSDC speech order and timer rules, as pure functions
  styles/
    tokens.css          every colour, size and shadow as a CSS variable
    index.css, fonts.css
```

## A feature folder

Every feature follows the same shape, so once you know one you can read them all. Take `src/features/topics/` as the example:

| File | Job | Rule |
|---|---|---|
| `strings.ts` | Every word the user sees | No user-visible text anywhere else, so the app can be translated later |
| `topics.ts`, `voting.ts` (often `api.ts`) | Data calls: `getSupabase().from(...)` or `.rpc(...)`, and turning rows into typed objects | No React here. Turns server errors into plain results |
| `TopicList.tsx`, `TopicDetailView.tsx` | **Views**: draw the screen from props | No data calls. Easy to test with fake props |
| `pages.tsx` | **Pages**: connect a view to real data with `useQuery`, read URL params, handle errors | Kept thin |
| `*.test.ts(x)` | Tests for the data layer and the views | Next to the file they test |

Splitting **view** from **page** is the most important habit. The view can be tested without a database, and the page is so small there is little to go wrong.

Some data functions take the client as a parameter (`redeemInvite(supabase, code)` in `src/features/invite-code/api.ts`). That lets a test pass a fake client with only an `rpc` method.

## How a page gets its data

```tsx
// src/features/topics/pages.tsx (shortened)
const list = useQuery({
  queryKey: ['topics', category, search, page],   // cache key: changes when the filters change
  queryFn: () => loadTopics(category, search, page),
  retry: false,
});
if (list.isError) return <ErrorState onRetry={() => void list.refetch()} />;
return <TopicList topics={list.data?.topics ?? []} ... />;
```

- **Read** with `useQuery`. Give it a key that includes every input.
- **Change** with a plain async call or `useMutation`, then `queryClient.invalidateQueries({ queryKey: [...] })` so lists refresh.
- **Filters go in the URL** (`?q=&cat=&page=`) so back, refresh and sharing all work.
- Show `EmptyState`, `ErrorState` and loading states from `src/features/shell/States.tsx`. Never leave a blank screen.

## Signed-in state

`useViewer` (`src/features/session/viewer.ts`) listens to Supabase login changes and reads the person's role and display name from their `profiles` row. `App` passes the role down to the shell and the route guards. The role in the browser only decides what to **show**; see [`ROLES-AND-PERMISSIONS.md`](ROLES-AND-PERMISSIONS.md).

Student logins go through the `child-login` Edge Function (`src/features/auth/authApi.ts`). Parents, mentors and staff use normal Supabase email or Google login. Council and operator pages also need the authenticator app (`src/features/admin-access/`).

## Live debate features (Realtime)

The debate room (`src/features/debate-room/`) uses Supabase Realtime **private channels**, one per debate and purpose:

| Channel | Data file | What changes |
|---|---|---|
| `debate:<id>:timer` | `src/features/timer/sharedTimer.ts` | Shared speech timer |
| `debate:<id>:poi` | `src/features/timer/poi.ts` | Points of information queue |
| `debate:<id>:chat` | `src/features/chat/chat.ts` | Chat and source links |
| `debate:<id>:poll` | `src/features/poll/debatePoll.ts` | Live poll counts |

The database decides who may listen, and **no browser may send** on these channels: every change is a database function, which then broadcasts. The timer works by sending the server start time; each browser counts locally with the pure rules in `src/lib/wsdc/timer.ts`, so the clock stays in step without a message every second.

## Styling

- **Colours only from tokens.** `src/styles/tokens.css` defines them; `tailwind.config.js` maps them to class names (`bg-surface`, `text-brand`, `bg-prop`). A test (`src/styles/noHardcodedColour.test.ts`) fails if you type a colour code in a component.
- **The design kit first.** Use `Button`, `Card`, `Field`, `Dialog` and friends from `src/components/ui` before writing your own.
- The look is "neon dark": dark only, red and gold. `docs/design/README.md` is the authority; `docs/PRD.md` section 12 covers size, motion, contrast and touch targets (44 px minimum).
- Respect reduced motion. Animations must stop when the user's device asks for less motion.

## Accessibility checklist for every screen
- One `h1` per page. Sections use `h2`.
- Every input has a visible label (`Field` does this). Errors are linked with `aria-describedby`.
- Everything works with the keyboard, with a visible focus ring.
- Buttons and links are at least 44 px tall.
- Lint runs `eslint-plugin-jsx-a11y`, and `src/app/a11y.test.tsx` checks pages with axe.

## Performance
- Every page except the home page and the error pages is loaded lazily with `lazyPage` in `App.tsx`.
- `npm run guards` fails the build if the JavaScript grows past its size budget. Prefer small changes, and do not add a big library without asking.

## Adding a new page
1. Make or reuse a folder in `src/features/`. Add `strings.ts`, a data file, a view and a page.
2. Add a `lazyPage(...)` line and a `<Route>` in `src/app/App.tsx`, inside the right guard.
3. Add a menu link in `src/features/shell/nav.ts` if it needs one.
4. Write tests for the view (with fake props) and the data file (with a fake client).
5. Update the route list in `CLAUDE.md` ("Current state (actuals)") and [`FEATURE-MAP.md`](FEATURE-MAP.md).
