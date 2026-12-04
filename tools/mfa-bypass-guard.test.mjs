// T-177: the test-only authenticator bypass may only ever apply to @example.invalid accounts.
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const dir = 'supabase/migrations';
const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
const all = files.map((f) => ({ f, sql: readFileSync(`${dir}/${f}`, 'utf8') }));

describe('test_mfa_bypass guard', () => {
  it('every definition of test_mfa_bypass restricts to @example.invalid and needs the setting', () => {
    const defs = all.filter((x) => /function public\.test_mfa_bypass\(\)/i.test(x.sql));
    expect(defs.length).toBeGreaterThan(0);
    for (const d of defs) {
      expect(d.sql, d.f).toMatch(/like '%@example\.invalid'/);
      expect(d.sql, d.f).toMatch(/key = 'test_mfa_bypass'/);
      expect(d.sql, d.f).toMatch(/\)\s+and coalesce\(\(select u\.email like '%@example\.invalid'/);
    }
  });
  it('is not granted to anon', () => {
    for (const x of all.filter((y) => /test_mfa_bypass\(\)/.test(y.sql))) {
      expect(x.sql, x.f).not.toMatch(/grant execute on function public\.test_mfa_bypass\(\) to[^;]*anon/i);
    }
  });
  it('no other migration mentions the bypass outside the helper calls', () => {
    for (const x of all) {
      if (/test_mfa_bypass/.test(x.sql) && !/function public\.test_mfa_bypass/i.test(x.sql)) {
        // Only is_admin_mfa / is_operator_mfa may call it, always together with the aal2 check.
        for (const m of x.sql.matchAll(/[^\n]*test_mfa_bypass\(\)[^\n]*/g)) {
          expect(m[0], x.f).toMatch(/aal.*=\s*'aal2'|aal2/);
        }
      }
    }
  });
  it('is off by default: no migration inserts the setting as true', () => {
    for (const x of all) {
      const code = x.sql.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n');
      expect(code, x.f).not.toMatch(/insert into public\.settings[^;]*'test_mfa_bypass'/i);
    }
  });
});
