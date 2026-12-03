import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { AppRoutes } from './App';
import { shellStrings } from '../features/shell/strings';
// @ts-expect-error plain .mjs helper without types
import { countH1, findImgsWithoutAlt } from '../../tools/guards-lib.mjs';

// Add every production route path here as routes are built.
// (The dev-only /design gallery is left out: it is not in the production bundle.)
const paths = [
  '/about',
  '/how-it-works',
  '/contact',
  '/help',
  '/terms',
  '/privacy',
  '/code-of-conduct',
  '/signup',
  '/forgot-password',
  '/',
  '/debates',
  '/topics',
  '/topics/propose',
  '/topics/00000000-0000-0000-0000-000000000000',
  '/me',
  '/queue',
  '/login',
  '/no-such-page',
];

afterEach(cleanup);

/** Renders a route and waits for its lazily loaded page to replace the loading message. */
async function renderRoute(path: string): Promise<string> {
  const { container } = render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes viewer="council" />
    </MemoryRouter>,
  );
  await waitFor(() => expect(screen.queryByText(shellStrings.loadingPage)).toBeNull());
  return container.innerHTML;
}

describe.each(paths)('route %s', (path) => {
  it('has exactly one h1', async () => {
    expect(countH1(await renderRoute(path))).toBe(1);
  });
  it('has alt text on every img', async () => {
    expect(findImgsWithoutAlt(await renderRoute(path))).toEqual([]);
  });
});
