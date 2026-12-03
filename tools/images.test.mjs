// T-161: every file in public/images stays within its byte limit, even ones the Art map does not
// list yet, and nothing else (no SVG with script, no other format) sneaks in.
import { describe, it, expect } from 'vitest';
import { readdirSync, statSync } from 'node:fs';

const dir = 'public/images';
const files = readdirSync(dir);

describe('public/images', () => {
  it('has files', () => expect(files.length).toBeGreaterThanOrEqual(17));
  it.each(files)('%s is a webp under 150 KB or a jpg under 300 KB', (f) => {
    const size = statSync(`${dir}/${f}`).size;
    if (f.endsWith('.webp')) expect(size).toBeLessThan(150_000);
    else if (f.endsWith('.jpg')) expect(size).toBeLessThan(300_000);
    else throw new Error(`${f}: only .webp and .jpg are allowed`);
  });
});
