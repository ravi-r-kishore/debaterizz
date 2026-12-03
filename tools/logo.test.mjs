// T-131: favicon, touch icon and logo files exist at the sizes named, use the token colours,
// and are linked from index.html. The PWA test covers the manifest icons.
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { inflateSync } from 'node:zlib';

const read = (p) => readFileSync(p, 'utf8');
const tokens = read('src/styles/tokens.css');
const alias = { prop: 'accent-gold', opp: 'accent-red', brand: 'accent-red' };
const token = (name) => new RegExp(`--${alias[name] ?? name}:\\s*(#[0-9a-fA-F]{6})`).exec(tokens)[1].toLowerCase();

function pngSize(path) {
  const buf = readFileSync(path);
  expect(buf.subarray(1, 4).toString()).toBe('PNG');
  inflateSync(buf.subarray(buf.indexOf('IDAT') + 4, buf.indexOf('IEND') - 8));
  return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
}

describe('favicon and touch icon', () => {
  it('favicon.svg exists, is plain SVG with a title and no script or remote link', () => {
    const svg = read('public/favicon.svg');
    expect(svg).toContain('<svg');
    expect(svg).toContain('viewBox="0 0 64 64"');
    expect(svg).toContain('<title>DebateRizz</title>');
    expect(svg).not.toMatch(/<script|href=|url\(http|on\w+=/i);
  });
  it('favicon.svg uses the brand tokens: prop, opp and bg', () => {
    const svg = read('public/favicon.svg').toLowerCase();
    for (const t of ['prop', 'opp', 'bg']) expect(svg).toContain(token(t));
  });
  it('has a 32 px PNG favicon and a 180 px Apple touch icon', () => {
    expect(pngSize('public/icons/favicon-32.png')).toEqual([32, 32]);
    expect(pngSize('public/icons/apple-touch-icon.png')).toEqual([180, 180]);
  });
  it('index.html links the svg, the png fallback and the touch icon', () => {
    const html = read('index.html');
    expect(html).toMatch(/rel="icon" href="\/favicon\.svg" type="image\/svg\+xml"/);
    expect(html).toMatch(/rel="icon" href="\/icons\/favicon-32\.png" sizes="32x32" type="image\/png"/);
    expect(html).toMatch(/rel="apple-touch-icon" href="\/icons\/apple-touch-icon\.png"/);
    expect(html).toContain(`content="${token('bg')}"`);
  });
  it('every linked icon file exists', () => {
    for (const f of ['public/favicon.svg', 'public/icons/favicon-32.png', 'public/icons/apple-touch-icon.png'])
      expect(existsSync(f), f).toBe(true);
  });
});
