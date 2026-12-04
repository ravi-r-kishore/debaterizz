import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { stampServiceWorker } from './sw-stamp.mjs';

const read = (p) => readFileSync(p, 'utf8');

describe('service worker cache name (T-173)', () => {
  const sw = read('public/sw.js');
  it('has a build placeholder in the cache name', () => {
    expect(sw).toMatch(/const CACHE = 'debaterizz-shell-__BUILD_ID__';/);
  });
  it('stamping replaces the placeholder, so two builds give two cache names', () => {
    const a = stampServiceWorker(sw, 'aaa111');
    const b = stampServiceWorker(sw, 'bbb222');
    expect(a).toContain("'debaterizz-shell-aaa111'");
    expect(a).not.toContain('__BUILD_ID__');
    expect(a).not.toBe(b);
  });
  it('refuses a source without the placeholder or an empty id', () => {
    expect(() => stampServiceWorker("const CACHE = 'x';", 'a')).toThrow();
    expect(() => stampServiceWorker(sw, '')).toThrow();
  });
  it('does not precache or serve the manifest cache-first', () => {
    const shell = sw.split('\n').find((l) => l.startsWith('const SHELL'));
    expect(shell).not.toContain('manifest');
    expect(sw).toMatch(/manifest\.webmanifest/); // handled network-first
    expect(sw).toMatch(/NETWORK_FIRST/);
  });
  it('vite config stamps dist/sw.js at build time', () => {
    const cfg = read('vite.config.ts');
    expect(cfg).toContain('stampServiceWorker');
    expect(cfg).toContain('sw.js');
  });
  it('_headers asks browsers to always revalidate sw.js and the manifest', () => {
    const h = read('public/_headers');
    for (const path of ['/sw.js', '/manifest.webmanifest']) {
      const block = h.split(/\n\s*\n/).find((b) => b.trim().startsWith(path));
      expect(block, path).toBeTruthy();
      expect(block).toMatch(/Cache-Control: public, max-age=0, must-revalidate/);
    }
  });
});
