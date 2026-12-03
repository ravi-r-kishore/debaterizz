// T-112: axe on every route in light and dark, a check that no route is missing from the list,
// and reduced-motion and keyboard-order checks. Colour contrast is checked on the tokens in
// src/styles/tokens.test.ts (jsdom has no layout, so axe cannot measure it here).
import { readFileSync } from 'node:fs';
import { cleanup, render } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import axe from 'axe-core';
import { afterEach, describe, expect, it } from 'vitest';
import { AppRoutes } from './App';

const ID = '00000000-0000-0000-0000-000000000000';

function routePaths(): string[] {
  const src = readFileSync('src/app/App.tsx', 'utf8');
  const found = new Set<string>();
  for (const m of src.matchAll(/path="([^"]+)"/g)) found.add(m[1]!);
  for (const m of src.matchAll(/^\s+'((?:council|operator)\/[a-z-]+)',$/gm)) found.add(m[1]!);
  found.delete('*');
  return [...found].map((p) => '/' + p.replace(/:id/g, ID)).concat(['/', '/no-such-page']);
}

const paths = routePaths();

afterEach(() => {
  document.documentElement.classList.remove('dark');
  cleanup();
});

describe('route list', () => {
  it('finds the routes in App.tsx', () => {
    expect(paths.length).toBeGreaterThan(45);
    expect(paths).toContain('/operator/mentors');
    expect(paths).toContain(`/dossiers/${ID}/edit`);
  });
});

describe.each(['light', 'dark'] as const)('axe, %s theme', (theme) => {
  it.each(paths)('%s has no violations', async (path) => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    render(
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes viewer="council" />
      </MemoryRouter>,
    );
    const r = await axe.run(document.body, {
      rules: { 'color-contrast': { enabled: false }, 'page-has-heading-one': { enabled: false } },
    });
    expect(r.violations.map((v) => `${v.id}: ${v.nodes[0]?.html.slice(0, 120)}`)).toEqual([]);
  });
});

describe('keyboard order', () => {
  it('the skip link is the first focusable thing and points at main content', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <AppRoutes />
      </MemoryRouter>,
    );
    const first = document.body.querySelector<HTMLElement>(
      'a[href], button, input, select, textarea, [tabindex="0"]',
    );
    expect(first?.getAttribute('href')).toMatch(/^#/);
    const target = first?.getAttribute('href')?.slice(1) ?? '';
    expect(document.getElementById(target)).not.toBeNull();
  });
  it('no positive tabindex anywhere', () => {
    for (const path of paths) {
      const html = renderToStaticMarkup(
        <MemoryRouter initialEntries={[path]}>
          <AppRoutes viewer="council" />
        </MemoryRouter>,
      );
      expect(html, path).not.toMatch(/tabindex="[1-9]/i);
    }
  });
});

describe('reduced motion', () => {
  const css = readFileSync('src/styles/index.css', 'utf8');
  it('turns animation and transition off under prefers-reduced-motion', () => {
    const block = css.slice(css.indexOf('prefers-reduced-motion'));
    expect(block).toMatch(/animation[^;]*:\s*none|animation-duration:\s*0/);
    expect(block).toMatch(/transition[^;]*:\s*none|transition-duration:\s*0/);
  });
  it('has a visible focus style', () => {
    expect(css).toMatch(/:focus-visible/);
  });
});
