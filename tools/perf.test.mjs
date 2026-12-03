// T-113: performance guards. First-load JavaScript is what index.html loads at once (the entry file
// and its preloads), not every chunk. Routes must be split so the first load stays small.
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { checkSplit, findImgsWithoutSize, findNonLazyImgs, firstLoadScripts } from './perf-lib.mjs';

describe('firstLoadScripts', () => {
  it('lists the entry script and modulepreloads, not lazy chunks', () => {
    const html =
      '<script type="module" crossorigin src="/assets/index-AAA.js"></script>' +
      '<link rel="modulepreload" crossorigin href="/assets/vendor-BBB.js">' +
      '<link rel="stylesheet" href="/assets/index-CCC.css">';
    expect(firstLoadScripts(html)).toEqual(['/assets/index-AAA.js', '/assets/vendor-BBB.js']);
  });
  it('is empty for a page with no script', () => {
    expect(firstLoadScripts('<p>hi</p>')).toEqual([]);
  });
});

describe('image rules (PRD 12.9)', () => {
  it('flags an img without width and height', () => {
    expect(findImgsWithoutSize('<img src="a.webp" alt="x">')).toHaveLength(1);
    expect(findImgsWithoutSize('<img src="a.webp" alt="x" width="10">')).toHaveLength(1);
  });
  it('accepts an img with both', () => {
    expect(findImgsWithoutSize('<img src="a.webp" alt="x" width="10" height="20">')).toEqual([]);
  });
  it('flags an img that is not lazy-loaded', () => {
    expect(findNonLazyImgs('<img src="a.webp" alt="x" width="1" height="1">')).toHaveLength(1);
    expect(
      findNonLazyImgs('<img src="a.webp" alt="x" width="1" height="1" loading="lazy">'),
    ).toEqual([]);
  });
  it('no source file renders an img without width, height and lazy loading', () => {
    const bad = [];
    const walk = (dir) => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        const p = `${dir}/${e.name}`;
        if (e.isDirectory()) walk(p);
        else if (/\.tsx$/.test(e.name) && !/\.test\.tsx$/.test(e.name)) {
          const src = readFileSync(p, 'utf8');
          const tags = [...src.matchAll(/<img\b[\s\S]*?\/?>/g)].map((m) => m[0]);
          for (const t of tags) {
            if (!/\bwidth=/.test(t) || !/\bheight=/.test(t) || !/\bloading=/.test(t))
              bad.push(`${p}: ${t.slice(0, 60)}`);
          }
        }
      }
    };
    walk('src');
    expect(bad).toEqual([]);
  });
});

describe('checkSplit', () => {
  it('fails when everything is in one file', () => {
    expect(checkSplit({ chunks: 1 })).not.toBeNull();
  });
  it('fails when there are too few chunks', () => {
    expect(checkSplit({ chunks: 7 })).not.toBeNull();
  });
  it('passes when routes are split', () => {
    expect(checkSplit({ chunks: 12 })).toBeNull();
  });
});

describe('route splitting in App.tsx', () => {
  const src = readFileSync('src/app/App.tsx', 'utf8');
  it('loads page groups with lazy imports', () => {
    expect((src.match(/lazyPage\(/g) ?? []).length).toBeGreaterThanOrEqual(15);
  });
  it('keeps one Suspense around the routes inside the shell', () => {
    expect(readFileSync('src/features/shell/AppShell.tsx', 'utf8')).toContain('<Suspense');
  });
});
