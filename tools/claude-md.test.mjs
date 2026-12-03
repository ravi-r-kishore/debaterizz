import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const md = readFileSync('CLAUDE.md', 'utf8');
const section = md.split('## Current state (actuals)')[1]?.split('\n## ')[0] ?? '';

describe('CLAUDE.md actuals section', () => {
  it('exists, with a dated "Last updated" line', () => {
    expect(section).not.toBe('');
    expect(section).toMatch(/_Last updated: \d{4}-\d{2}-\d{2}/);
  });
  it('is part of the start and done rules', () => {
    expect(md).toMatch(/Read "Current state \(actuals\)"/);
    expect(md).toMatch(/"Current state \(actuals\)" below is updated/);
  });
  it('holds no secret-looking values or email addresses', () => {
    expect(section).not.toMatch(/sb_secret_|eyJ[A-Za-z0-9_-]{20,}|-----BEGIN/);
    expect(section).not.toMatch(/[\w.+-]+@[\w-]+\.[a-z]{2,}/i);
  });
  it('names every route file path it claims by checking the router mentions them', () => {
    const app = readFileSync('src/app/App.tsx', 'utf8');
    for (const r of ['set-password', 'enrol-authenticator', 'verify-authenticator', 'operator', 'council']) {
      expect(section).toContain(r);
      expect(app).toContain(r);
    }
  });
});
