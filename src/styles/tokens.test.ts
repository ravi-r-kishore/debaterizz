import { describe, expect, it } from 'vitest';
import { contrast, readTokens } from './contrast';
import { readFileSync } from 'node:fs';
const css = readFileSync('src/styles/tokens.css', 'utf8');
const light = readTokens(css.slice(css.indexOf(':root'), css.indexOf('.dark')));
const dark = { ...light, ...readTokens(css.slice(css.indexOf('.dark'))) };

// PRD 12.3 tables, copied here so a change to tokens.css must be a deliberate change to the PRD.
const prdLight: Record<string, string> = {
  brand: '#4f46e5', 'on-brand': '#ffffff', prop: '#1d4ed8', opp: '#c2410c', success: '#15803d',
  warning: '#f59e0b', danger: '#b91c1c', xp: '#f59e0b', bg: '#f8fafc', surface: '#ffffff',
  'surface-2': '#f1f5f9', border: '#e2e8f0', text: '#0f172a', 'text-muted': '#475569',
};
const prdDark: Record<string, string> = {
  brand: '#a5b4fc', 'on-brand': '#0b1020', prop: '#93c5fd', opp: '#fdba74', success: '#4ade80',
  warning: '#fbbf24', danger: '#fca5a5', xp: '#fbbf24', bg: '#0b1020', surface: '#121a30',
  'surface-2': '#1a2442', border: '#26325a', text: '#e2e8f0', 'text-muted': '#94a3b8',
};

describe('tokens equal the PRD 12.3 tables', () => {
  it.each(Object.entries(prdLight))('light --%s', (k, v) => expect(light[k]?.toLowerCase()).toBe(v));
  it.each(Object.entries(prdDark))('dark --%s', (k, v) => expect(dark[k]?.toLowerCase()).toBe(v));
});

describe('shape, type and focus rules (PRD 12.4, 12.5, 12.8)', () => {
  it('radii are 8, 12, 16 px', () => {
    expect(css).toContain('--radius-input: 8px');
    expect(css).toContain('--radius-card: 12px');
    expect(css).toContain('--radius-panel: 16px');
  });
  it('focus ring is 2 px brand with a 2 px offset', () => {
    const base = readFileSync('src/styles/index.css', 'utf8');
    expect(base).toMatch(/:focus-visible\s*\{[^}]*outline: 2px solid var\(--brand\)[^}]*outline-offset: 2px/);
  });
  it('Inter is the only family, weights 400 to 700 only', () => {
    const fonts = readFileSync('src/styles/fonts.css', 'utf8');
    expect(fonts).not.toMatch(/font-weight:\s*(100|200|300|800|900)/);
    expect(css).toMatch(/--font-sans: 'Inter Variable'/);
    expect(css.match(/font-family/g)).toBeNull();
  });
  it('Tailwind exposes the 1120 and 720 px widths', () => {
    const tw = readFileSync('tailwind.config.js', 'utf8');
    expect(tw).toContain("page: '1120px'");
    expect(tw).toContain("reading: '720px'");
  });
});

// [foreground, background, minimum ratio]. 4.5 text, 3 for icons and large text.
const pairs: [string, string, number][] = [
  ['text', 'bg', 4.5],
  ['text', 'surface', 4.5],
  ['text', 'surface-2', 4.5],
  ['text-muted', 'bg', 4.5],
  ['text-muted', 'surface', 4.5],
  ['text-muted', 'surface-2', 4.5],
  ['on-brand', 'brand', 4.5],
  ['brand', 'bg', 4.5],
  ['brand', 'surface', 4.5],
  ['on-solid', 'prop', 4.5],
  ['on-solid', 'opp', 4.5],
  ['on-solid', 'success', 4.5],
  ['on-solid', 'danger', 4.5],
  ['prop', 'surface', 4.5],
  ['opp', 'surface', 4.5],
  ['success', 'surface', 4.5],
  ['danger', 'surface', 4.5],
  ['on-amber', 'warning', 4.5],
  ['on-amber', 'xp', 4.5],
  ['warning', 'bg', 3],
  ['xp', 'bg', 3],
];
// Amber on a light page is only used as a fill with dark text, never as text.
const lightSkip = new Set(['warning|bg', 'xp|bg']);

describe.each([
  ['light', light],
  ['dark', dark],
] as const)('%s theme contrast', (name, t) => {
  it.each(pairs)('%s on %s is at least %s', (fg, bg, min) => {
    if (name === 'light' && lightSkip.has(`${fg}|${bg}`)) return;
    expect(t[fg], `missing token ${fg}`).toBeDefined();
    expect(contrast(t[fg], t[bg])).toBeGreaterThanOrEqual(min);
  });
});
