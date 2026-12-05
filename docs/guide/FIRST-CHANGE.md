# Your first change, end to end

A worked example so you can see the whole path once. The change is made up and small: **show a "characters left" counter under the motion box on `/topics/propose`.** Follow the same steps for any real task the Operator gives you.

## 1. Get a task and a branch

Ask the Operator or Deputy for a task from `PROGRESS.md`. Then:

```
git checkout main
git pull
git checkout -b t-999-motion-counter
```

## 2. Find the code

- The route `/topics/propose` is in `src/app/App.tsx`. It loads `ProposeMotionPage` from `src/features/topics/pages.tsx`.
- That page draws the **view** `src/features/topics/ProposeMotion.tsx` and passes it `proposeMotion` from `src/features/topics/topics.ts`.
- The words are in `src/features/topics/strings.ts`.
- The limits are in `motionProblems` in `topics.ts`, and the database has its own: `motions.text` must be 5 to 300 characters (migration 10). The browser check is only for friendliness; the database check is the real one.

[`FEATURE-MAP.md`](FEATURE-MAP.md) is the quickest way to find a folder.

## 3. Write the test first

In `src/features/topics/topics.test.tsx` (next to the other `ProposeMotion` tests):

```tsx
it('shows how many characters are left', () => {
  render(<ProposeMotion onSubmit={async () => {}} />);
  fireEvent.change(screen.getByLabelText(s.motionLabel), { target: { value: 'This house would' } });
  expect(screen.getByText(s.charsLeft(284))).toBeTruthy();
});
```

Run it and watch it fail (there is no `charsLeft` yet):

```
npx vitest run src/features/topics
```

## 4. Make the change

1. Add the words to `strings.ts`, never in the component:
   ```ts
   charsLeft: (n: number) => `${n} characters left`,
   ```
2. Show it in `ProposeMotion.tsx` under the motion field, using a token colour class such as `text-muted`, never a colour code.
3. Keep the limit in one place. If you need the number 300 in the browser, export it from `topics.ts` next to `motionProblems`, and do not change the database limit.

Run the test again until it passes.

## 5. Check everything

```
npm run check
```

If lint complains about accessibility (for example a missing label), fix the cause. Never turn the rule off.

## 6. Look at it

`npm run dev`, sign in, open http://localhost:5173/topics/propose. Try it with the keyboard only, and at phone width in the browser's developer tools.

## 7. Commit and open a pull request

```
git add src/features/topics
git commit -m "T-999: characters-left counter on the propose form"
git push -u origin t-999-motion-counter
```

Then open a pull request on GitHub. In the description say what changed, how you tested it, and anything a reviewer should look at. If you added or changed a route, a migration, an Edge Function or a command, update "Current state (actuals)" in `CLAUDE.md` and the matching page in this guide in the same pull request.

## What changes for a database task

Steps 3 and 4 move into SQL: write a pgTAP test in `supabase/tests/`, add a **new** migration, run `npm run db:reset` and `npm run db:test`, and list the files in `docs/HUMAN-REVIEW.md`. See [`DATABASE.md`](DATABASE.md). Your pull request must say that a human has to apply the migration to the live project.
