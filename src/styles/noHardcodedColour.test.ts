// T-166: sweep guard. No hard-coded hex colours and no banned Tailwind palette classes in src.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx|css)$/.test(name) && !/\.test\.(ts|tsx)$/.test(name)) out.push(p);
  }
  return out;
}

const files = walk('src').filter((f) => !f.replace(/\\/g, '/').endsWith('src/styles/tokens.css'));
const HEX = /#[0-9a-fA-F]{8}\b|#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/;
const PALETTE = /\b(?:[a-z]+:)*[a-z-]*-(?:blue|orange|indigo|amber|green)-\d{2,3}\b/;

describe('colour sweep', () => {
  it('finds source files to scan', () => {
    expect(files.length).toBeGreaterThan(50);
  });
  it('has no hard-coded hex colour outside tokens.css', () => {
    const bad = files.filter((f) => HEX.test(readFileSync(f, 'utf8')));
    expect(bad).toEqual([]);
  });
  it('has no blue, orange, indigo, amber or green palette class', () => {
    const bad = files.filter((f) => PALETTE.test(readFileSync(f, 'utf8')));
    expect(bad).toEqual([]);
  });
  it('the palette pattern really catches the banned classes', () => {
    expect(PALETTE.test('class="bg-blue-500"')).toBe(true);
    expect(PALETTE.test('hover:text-amber-600')).toBe(true);
    expect(PALETTE.test('bg-brand text-on-brand')).toBe(false);
    expect(HEX.test('color: #ff0000')).toBe(true);
  });
});
