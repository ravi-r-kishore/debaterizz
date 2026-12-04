import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(p, 'utf8');
const SITE = 'https://debaterizz.pages.dev';

describe('share and search basics (T-172)', () => {
  const html = read('index.html');
  it('has a meta description and og title and description', () => {
    expect(html).toMatch(/<meta name="description" content="[^"]{40,}"/);
    expect(html).toMatch(/<meta property="og:title" content="[^"]+"/);
    expect(html).toMatch(/<meta property="og:description" content="[^"]{40,}"/);
    expect(html).toMatch(/<meta property="og:type" content="website"/);
  });
  it('uses absolute image URLs for og:image and twitter:image', () => {
    expect(html).toContain('<meta property="og:image" content="' + SITE + '/images/share-og.jpg"');
    expect(html).toContain('<meta name="twitter:image" content="' + SITE + '/images/share-og.jpg"');
    expect(html).not.toMatch(/content="\/images\//);
  });
  it('ships robots.txt, sitemap.xml and favicon.ico as real files', () => {
    const robots = read('public/robots.txt');
    expect(robots).toMatch(/User-agent: \*/);
    expect(robots).toContain('Sitemap: ' + SITE + '/sitemap.xml');
    expect(robots).toMatch(/Disallow: \/me/);
    const map = read('public/sitemap.xml');
    expect(map).toContain('<loc>' + SITE + '/</loc>');
    expect(map).toContain('<loc>' + SITE + '/about</loc>');
    expect(map).not.toContain('/queue');
    const ico = readFileSync('public/favicon.ico');
    expect(ico.readUInt16LE(0)).toBe(0);
    expect(ico.readUInt16LE(2)).toBe(1);
  });
  // The built output is checked after the build, by tools/run-guards.mjs.
});
