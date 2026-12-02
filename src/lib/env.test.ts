import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseEnv } from './env';

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return sourceFiles(p);
    return /\.(ts|tsx)$/.test(n) && !/\.test\./.test(n) ? [p] : [];
  });
}

describe('env', () => {
  it('accepts valid public settings', () => {
    const env = parseEnv({ VITE_SUPABASE_URL: 'http://localhost:54321', VITE_SUPABASE_ANON_KEY: 'anon' });
    expect(env.VITE_SUPABASE_URL).toContain('localhost');
  });
  it('rejects missing settings with a helpful message', () => {
    expect(() => parseEnv({})).toThrow(/VITE_SUPABASE_URL/);
  });
});

describe('service-role key never reaches browser code', () => {
  it('no file in src mentions a service-role key', () => {
    const bad = sourceFiles('src').filter((f) => /service[_-]?role/i.test(readFileSync(f, 'utf8')));
    expect(bad).toEqual([]);
  });
  it('.env.example has no VITE_ service-role variable', () => {
    expect(readFileSync('.env.example', 'utf8')).not.toMatch(/VITE_\w*SERVICE/i);
  });
});
