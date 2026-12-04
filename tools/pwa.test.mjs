import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { inflateSync } from 'node:zlib';

const read = (p) => readFileSync(p, 'utf8');
const manifest = () => JSON.parse(read('public/manifest.webmanifest'));

function pngSize(path) {
  const buf = readFileSync(path);
  expect(buf.subarray(1, 4).toString()).toBe('PNG');
  inflateSync(buf.subarray(buf.indexOf('IDAT') + 4, buf.indexOf('IEND') - 8)); // data decodes
  return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
}

describe('web app manifest (PRD 12.10)', () => {
  it('has the required identity and display fields', () => {
    const m = manifest();
    expect(m.name).toBe('DebateRizz');
    expect(m.short_name).toBe('DebateRizz');
    expect(m.display).toBe('standalone');
    expect(m.orientation).toBe('any');
    expect(m.start_url).toBe('/');
    expect(m.theme_color).toBe('#000000'); // --bg (T-167)
    expect(m.background_color).toBe('#000000'); // --bg
  });
  it('theme and background match the tokens', () => {
    const css = read('src/styles/tokens.css');
    const m = manifest();
    expect(css).toContain(`--bg: ${m.theme_color}`);
    expect(css).toContain(`--bg: ${m.background_color}`);
  });
  it('has 192 and 512 icons, including maskable, and the files are real PNGs of that size', () => {
    const icons = manifest().icons;
    for (const size of [192, 512]) {
      for (const purpose of ['any', 'maskable']) {
        const i = icons.find((x) => x.sizes === `${size}x${size}` && x.purpose === purpose);
        expect(i, `${size} ${purpose}`).toBeTruthy();
        expect(i.type).toBe('image/png');
        expect(existsSync(`public${i.src}`)).toBe(true);
        expect(pngSize(`public${i.src}`)).toEqual([size, size]);
      }
    }
  });
  it('is linked from index.html with a theme colour', () => {
    const html = read('index.html');
    expect(html).toContain('rel="manifest" href="/manifest.webmanifest"');
    expect(html).toContain('name="theme-color"');
  });
});

describe('share image meta tags (T-167)', () => {
  const html = read('index.html');
  it('uses share-og.jpg for og:image and twitter:image with size meta and a large card', () => {
    expect(html).toContain('property="og:image" content="https://debaterizz.pages.dev/images/share-og.jpg"');
    expect(html).toContain('name="twitter:image" content="https://debaterizz.pages.dev/images/share-og.jpg"');
    expect(html).toContain('property="og:image:width" content="1200"');
    expect(html).toContain('property="og:image:height" content="630"');
    expect(html).toContain('name="twitter:card" content="summary_large_image"');
  });
  it('the image exists, is 1200 by 630 and is at most 300 KB', () => {
    const buf = readFileSync('public/images/share-og.jpg');
    expect(buf.length).toBeLessThanOrEqual(300 * 1024);
    let i = 2;
    while (i < buf.length) {
      const marker = buf[i + 1];
      if (marker >= 0xc0 && marker <= 0xc3) {
        expect([buf.readUInt16BE(i + 7), buf.readUInt16BE(i + 5)]).toEqual([1200, 630]);
        return;
      }
      i += 2 + buf.readUInt16BE(i + 2);
    }
    throw new Error('no JPEG size header');
  });
  it('the icon files exist at the sizes named', () => {
    expect(pngSize('public/icons/apple-touch-icon.png')).toEqual([180, 180]);
    expect(pngSize('public/icons/favicon-32.png')).toEqual([32, 32]);
  });
});

describe('service worker (app shell only)', () => {
  const sw = read('public/sw.js');
  it('only handles GET requests from our own origin', () => {
    expect(sw).toMatch(/request\.method !== 'GET'/);
    expect(sw).toMatch(/url\.origin !== self\.location\.origin/);
  });
  it('caches only the shell: pages, /assets, /fonts, icons', () => {
    expect(sw).toMatch(/\/assets\//);
    expect(sw).toMatch(/\/fonts\//);
  });
  it('never touches data or auth paths', () => {
    const never = sw.split('\n').find((l) => l.startsWith('const NEVER'));
    for (const w of ['rest', 'auth', 'functions', 'realtime', 'storage']) expect(never).toContain(w);
  });
  it('does not cache responses that carry cookies or are not ok', () => {
    expect(sw).toMatch(/response\.ok/);
    expect(sw).toMatch(/set-cookie|authorization/i);
  });
  it('has no remote code and no push or sync features', () => {
    expect(sw).not.toMatch(/importScripts|https?:\/\//);
    expect(sw).not.toMatch(/PushManager|pushManager|'push'|'sync'/);
  });
  it('removes old caches on activate', () => {
    expect(sw).toMatch(/caches\.delete/);
  });
});

describe('service worker registration', () => {
  it('registers only in production builds, from our own file', () => {
    const src = read('src/features/pwa/register.ts');
    expect(src).toContain('import.meta.env.PROD');
    expect(src).toContain("'/sw.js'");
  });
  it('is called from main.tsx', () => {
    expect(read('src/main.tsx')).toContain('registerServiceWorker');
  });
});
