import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AppRoutes } from './App';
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

describe.each(paths)('route %s', (path) => {
  const html = renderToStaticMarkup(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes viewer="council" />
    </MemoryRouter>,
  );
  it('has exactly one h1', () => {
    expect(countH1(html)).toBe(1);
  });
  it('has alt text on every img', () => {
    expect(findImgsWithoutAlt(html)).toEqual([]);
  });
});
