import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { backupName, decryptBackup, encryptBackup } from './backup-lib.mjs';

const pass = 'a-long-fake-passphrase-for-tests';
const sql = Buffer.from("insert into t values ('Test Child');\n");

describe('T-120 backup encryption', () => {
  it('round trips', () => {
    expect(decryptBackup(encryptBackup(sql, pass), pass).equals(sql)).toBe(true);
  });
  it('does not contain the plain text', () => {
    expect(encryptBackup(sql, pass).includes('Test Child')).toBe(false);
  });
  it('fails with the wrong passphrase', () => {
    const b = encryptBackup(sql, pass);
    expect(() => decryptBackup(b, 'another-long-fake-passphrase')).toThrow(/Wrong passphrase/);
  });
  it('fails if a byte is changed', () => {
    const b = encryptBackup(sql, pass);
    b[b.length - 1] ^= 1;
    expect(() => decryptBackup(b, pass)).toThrow(/damaged/);
  });
  it('refuses a short passphrase and a foreign file', () => {
    expect(() => encryptBackup(sql, 'short')).toThrow(/at least/);
    expect(() => decryptBackup(Buffer.alloc(100), pass)).toThrow(/Not a DebateRizz/);
  });
  it('uses a fresh salt each time', () => {
    expect(encryptBackup(sql, pass).equals(encryptBackup(sql, pass))).toBe(false);
  });
  it('names files by date', () => {
    expect(backupName(new Date('2026-12-03T10:00:00Z'))).toBe('debaterizz-2026-12-03.sql.enc');
  });
});

describe('T-120 keep-alive workflow', () => {
  const y = readFileSync('.github/workflows/keepalive.yml', 'utf8');
  it('runs daily and by hand, read-only, secrets by name only', () => {
    expect(y).toMatch(/cron: '\d+ \d+ \* \* \*'/);
    expect(y).toContain('workflow_dispatch');
    expect(y).toContain('contents: read');
    expect(y).toContain('secrets.SUPABASE_URL');
    expect(y).toContain('vars.VITE_SUPABASE_URL');
    expect(y).not.toMatch(/^\s+if:/m); // fail loudly, never skip silently
    expect(y).not.toMatch(/eyJ[A-Za-z0-9_-]{20,}/);
  });
  it('does not use the service-role key', () => {
    expect(y.toLowerCase()).not.toContain('service_role');
  });
});
