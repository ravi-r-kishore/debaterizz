import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { App } from './App';
// @ts-expect-error plain .mjs helper without types
import { countH1, findImgsWithoutAlt } from '../../tools/guards-lib.mjs';

// Add every production route's page component here as routes are built.
// (The dev-only /design gallery is left out: it is not in the production bundle.)
const routes: Record<string, () => JSX.Element> = { '/': App };

describe.each(Object.entries(routes))('route %s', (_path, Page) => {
  const html = renderToStaticMarkup(<Page />);
  it('has exactly one h1', () => {
    expect(countH1(html)).toBe(1);
  });
  it('has alt text on every img', () => {
    expect(findImgsWithoutAlt(html)).toEqual([]);
  });
});
