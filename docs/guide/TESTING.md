# Testing and checks

Tests are the gate. A change is not done because "it should work"; it is done when the checks pass.

## What `npm run check` runs

In this order, stopping at the first failure:

| Step | Command | Catches |
|---|---|---|
| Lint | `npm run lint` (ESLint with TypeScript, React Hooks and accessibility rules) | Mistakes and missing labels, alt text, keyboard support |
| Types | `npm run typecheck` (`tsc --noEmit`) | Wrong types, missing props, typos in names |
| Unit tests | `npm run test` (Vitest) | Broken behaviour in screens, data files, functions and tools |
| Build | `npm run build` (Vite) | Anything that stops the site from building |
| Guards | `npm run guards` (`tools/run-guards.mjs`) | Unsafe output in `dist/`: secret-shaped strings, a service key in the bundle, missing security headers, inline scripts, raw HTML injection, images without alt text, outside scripts or fonts, JavaScript and CSS over the size budget |

It takes a few minutes. Run it before every commit. GitHub runs it again on every pull request (`.github/workflows/ci.yml`).

## Where the tests are

| Tests | Runs with | Location |
|---|---|---|
| Screens and data files | Vitest + Testing Library, in a fake browser (jsdom) | `src/**/*.test.ts(x)`, next to the file they test |
| Edge Function logic | Vitest | `supabase/functions/_shared/*.test.ts` |
| Tools, guards, migrations read as text, workflow files | Vitest | `tools/*.test.mjs` |
| Database permissions | pgTAP, inside local Supabase | `supabase/tests/*.test.sql` (`npm run db:test`, needs Docker) |
| Browser journeys | Playwright | `e2e/*.spec.ts` (`npm run e2e`) |
| Performance and accessibility scores | Lighthouse CI | `npm run lighthouse` |

Some tests look at the rules of the project itself: `src/styles/noHardcodedColour.test.ts` (no colour codes outside the tokens), `src/app/a11y.test.tsx` (axe on every route), `tools/claude-md.test.mjs` (the "Current state" section in `CLAUDE.md` stays accurate).

## Running only some tests

```
npx vitest run src/features/topics             # one folder
npx vitest run src/features/topics/voting.test.tsx   # one file
npx vitest src/features/topics                 # watch mode: re-runs as you save
```

Fix the failing tests, then run the full `npm run check` once before you commit.

## Writing a component test

```tsx
import { expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { TopicList } from './TopicList';
import { topicStrings as s } from './strings';

it('shows a friendly message when no topic matches', () => {
  render(
    <MemoryRouter>
      <TopicList topics={[]} total={0} page={1} category={null} search="" categories={[]} onChange={() => {}} />
    </MemoryRouter>,
  );
  expect(screen.getByText(s.empty)).toBeTruthy();
});
```

- Use the words from `strings.ts` in tests, so a wording change does not break them.
- Click and type with `fireEvent` (`fireEvent.click(screen.getByRole('button', { name: s.send }))`).
- Find things the way a user would: by role and visible name, not by class names.
- Test views with fake props. Test data files with a fake client that has only the method you need (`{ rpc: async () => ({ data: 'ok', error: null }) }`).
- Pages that need a router: wrap them in `MemoryRouter`. `AppRoutes` in `src/app/App.tsx` exists so tests can do this.

## Writing a database test

Copy the setup block from an existing file such as `supabase/tests/topics.test.sql`. It:

1. starts a transaction (`begin;`) so nothing is kept,
2. makes fake users with ids like `tests.u('e1')`,
3. uses `tests.as_user('e1')` to act as that user (it sets the login token the policies read),
4. checks with pgTAP functions: `ok(...)`, `is(...)`, `throws_ok(...)`, `lives_ok(...)`,
5. ends with `select * from finish(); rollback;`.

For every rule, test the person who **can** and each person who **cannot**: a visitor (`anon`), each role, a pending account, and the author for "not your own item" rules.

## Security-critical tasks (🔒)

Tests first. Write them, run them, and see them fail **for the right reason** before you write the code. Then add each file you touched to `docs/HUMAN-REVIEW.md`.

## Never weaken a check

Do not delete or skip a test, loosen a policy, lower a budget or turn off a lint rule to make something pass. If a check seems wrong, say so in your pull request and ask the Operator.
