import { describe, expect, it } from 'vitest';
import { contrast, readTokens } from './contrast';
import { readFileSync } from 'node:fs';
const css = readFileSync('src/styles/tokens.css', 'utf8');
const t = readTokens(css);
const designJson = JSON.parse(readFileSync('docs/design/tokens.json', 'utf8'));

// docs/design/README.md section 2 (and tokens.json), copied here so a change to tokens.css
// must be a deliberate change to the design.
const design: Record<string, string> = {
  bg: '#000000', surface: '#0c0d0f', 'surface-raised': '#18191b', line: '#2a2b30', border: '#6b6e76',
  ink: '#ffffff', 'ink-muted': '#94979e', 'accent-red': '#ff3355', 'on-accent-red': '#000000',
  'brand-text': '#ff5c70', 'accent-gold': '#ffc21a', 'on-accent-gold': '#000000', 'focus-ring': '#ffffff',
  'on-prop': '#000000', 'on-opp': '#000000', 'on-xp': '#000000',
};

describe('tokens equal docs/design (README section 2)', () => {
  it.each(Object.entries(design))('--%s', (k, v) => expect(t[k]?.toLowerCase()).toBe(v));
  it('tokens.json agrees for every plain hex value', () => {
    for (const tok of designJson.color.tokens as { name: string; value: string }[]) {
      if (tok.value.startsWith('#')) expect(t[tok.name]?.toLowerCase(), tok.name).toBe(tok.value);
    }
  });
  it.each([
    ['brand', 'accent-red'], ['on-brand', 'on-accent-red'], ['prop', 'accent-gold'],
    ['opp', 'accent-red'], ['xp', 'accent-gold'], ['success', 'accent-gold'], ['danger', 'accent-red'],
  ])('--%s resolves to %s', (name, target) => {
    expect(css).toMatch(new RegExp(`--${name}:\\s*var\\(--${target}\\)`));
  });
  it.each([
    ['text', 'ink'], ['text-muted', 'ink-muted'], ['surface-2', 'surface-raised'], ['warning', 'accent-gold'],
    ['on-solid', 'on-accent-red'], ['on-amber', 'on-accent-gold'],
  ])('old name --%s still resolves (alias of %s)', (name, target) => {
    expect(css).toMatch(new RegExp(`--${name}:\\s*var\\(--${target}\\)`));
  });
});

describe('dark only', () => {
  it('has no light theme, no .dark block and no prefers-color-scheme code', () => {
    expect(css).not.toContain('.dark');
    expect(css).not.toContain('prefers-color-scheme');
    expect(css).toContain('color-scheme: dark');
    expect(css.match(/:root\s*\{/g)).toHaveLength(1);
  });
  it('index.html says the page is dark', () => {
    const html = readFileSync('index.html', 'utf8');
    expect(html).toContain('<meta name="color-scheme" content="dark" />');
    expect(html).toContain('content="#000000"');
  });
  it('no theme toggle or theme storage remains in the shell', () => {
    const shell = readFileSync('src/features/shell/AppShell.tsx', 'utf8');
    expect(shell).not.toMatch(/toggle|applyTheme|initialTheme/);
    expect(() => readFileSync('src/features/shell/theme.ts')).toThrow();
  });
});

describe('shape, type and focus rules', () => {
  it('radii are 8, 14, 22 px and a pill', () => {
    expect(css).toContain('--radius-sm: 8px');
    expect(css).toContain('--radius-md: 14px');
    expect(css).toContain('--radius-lg: 22px');
    expect(css).toContain('--radius-pill: 999px');
  });
  it('focus ring is 2 px white with a 2 px offset (design README: 2 px focus ring)', () => {
    const base = readFileSync('src/styles/index.css', 'utf8');
    expect(base).toMatch(/:focus-visible\s*\{[^}]*outline: 2px solid var\(--focus-ring\)[^}]*outline-offset: 2px/);
  });
  it('the one glow recipe exists as a token', () => {
    expect(css).toMatch(/--glow:\s*0 0 28px color-mix\(in srgb, var\(--brand\) 45%, transparent\)/);
  });
  it('Inter is the only text family, weights 400 to 700 only', () => {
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

// [foreground, background, minimum ratio]. 4.5 text, 3 for icons, large text and control borders.
const pairs: [string, string, number][] = [
  ['ink', 'bg', 4.5], ['ink', 'surface', 4.5], ['ink', 'surface-raised', 4.5],
  ['ink-muted', 'bg', 4.5], ['ink-muted', 'surface', 4.5], ['ink-muted', 'surface-raised', 4.5],
  ['on-accent-red', 'accent-red', 4.5], ['on-accent-gold', 'accent-gold', 4.5],
  ['brand-text', 'bg', 4.5], ['brand-text', 'surface', 4.5], ['brand-text', 'surface-raised', 4.5],
  ['accent-gold', 'bg', 4.5], ['accent-gold', 'surface', 4.5], ['accent-gold', 'surface-raised', 4.5],
  ['accent-red', 'bg', 3], ['accent-red', 'surface', 3],
  ['border', 'bg', 3], ['border', 'surface', 3], ['border', 'surface-raised', 3],
  ['focus-ring', 'bg', 3], ['focus-ring', 'surface', 3], ['focus-ring', 'surface-raised', 3],
  ['on-prop', 'accent-gold', 4.5], ['on-opp', 'accent-red', 4.5], ['on-xp', 'accent-gold', 4.5],
];
describe('contrast', () => {
  it.each(pairs)('%s on %s is at least %s', (fg, bg, min) => {
    expect(t[fg], `missing token ${fg}`).toBeDefined();
    expect(contrast(t[fg], t[bg])).toBeGreaterThanOrEqual(min);
  });
});
