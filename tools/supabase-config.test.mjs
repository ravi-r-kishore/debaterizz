import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const toml = readFileSync('supabase/config.toml', 'utf8');
const pkg = JSON.parse(readFileSync('package.json', 'utf8'));

describe('supabase config', () => {
  it('has the PRD auth settings', () => {
    expect(toml).toMatch(/jwt_expiry = 3600/);
    expect(toml).toMatch(/enable_refresh_token_rotation = true/);
    expect(toml).toMatch(/enable_confirmations = true/);
    expect(toml).toMatch(/enable_signup = true/);
  });
  it('has the db scripts', () => {
    for (const s of ['db:start', 'db:reset', 'db:test', 'db:types']) expect(pkg.scripts[s]).toBeTruthy();
  });
  it('never uses linked or push commands', () => {
    for (const v of Object.values(pkg.scripts)) expect(v).not.toMatch(/--linked|db push|link\b/);
  });
});
