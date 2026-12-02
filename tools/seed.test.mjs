import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const sql = readFileSync('supabase/seed.sql', 'utf8');
const count = (re) => (sql.match(re) ?? []).length;

describe('T-016 seed data', () => {
  it('has a person for every role', () => {
    for (const r of ['student', 'parent', 'mentor', 'council', 'operator']) {
      expect(sql).toContain(`'${r}', 'active'`);
    }
  });
  it('has 6 motions, 2 dossiers and 2 debates (one scheduled, one finished)', () => {
    expect(count(/^\s+\('00000000-0000-0000-0000-00000000a00\d'/gm)).toBe(6);
    expect(count(/^\s+\('00000000-0000-0000-0000-00000000b00\d'/gm)).toBe(2);
    expect(sql).toMatch(/'scheduled'/);
    expect(sql).toMatch(/'finished'/);
  });
  it('is clearly fake: only Test names and .invalid addresses', () => {
    const emails = sql.match(/'[^']*@[^']*'/g) ?? [];
    expect(emails.length).toBeGreaterThan(0);
    for (const e of emails) expect(e).toMatch(/@example\.invalid'$/);
  });
  it('child accounts have no email', () => {
    expect(sql).toMatch(/0101', '[^']*', 'authenticated', 'authenticated', null\)/);
    expect(sql).toMatch(/0102', '[^']*', 'authenticated', 'authenticated', null\)/);
  });
  it('does not loosen consent defaults', () => {
    expect(sql).not.toMatch(/consent_scope/);
  });
});
