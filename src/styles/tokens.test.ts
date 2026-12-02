import { describe, expect, it } from 'vitest';
import { contrast, readTokens } from './contrast';
import { readFileSync } from 'node:fs';
const css = readFileSync('src/styles/tokens.css', 'utf8');
const light = readTokens(css.slice(css.indexOf(':root'), css.indexOf('.dark')));
const dark = { ...light, ...readTokens(css.slice(css.indexOf('.dark'))) };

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
