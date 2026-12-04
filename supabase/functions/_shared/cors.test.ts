import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { corsHeaders } from './cors';

const LIVE = 'https://debaterizz.pages.dev';
const ALLOWED = `${LIVE}, http://localhost:5173`;

describe('corsHeaders', () => {
  it('allows the headers supabase-js sends', () => {
    const h = corsHeaders(LIVE, ALLOWED);
    const list = h['Access-Control-Allow-Headers'].split(',').map((s) => s.trim());
    expect(list).toEqual(expect.arrayContaining(['authorization', 'x-client-info', 'apikey', 'content-type']));
    expect(h['Access-Control-Allow-Methods']).toBe('POST, OPTIONS');
  });

  it('echoes a listed origin and varies on Origin', () => {
    expect(corsHeaders(LIVE, ALLOWED)['Access-Control-Allow-Origin']).toBe(LIVE);
    expect(corsHeaders('http://localhost:5173', ALLOWED)['Access-Control-Allow-Origin']).toBe('http://localhost:5173');
    expect(corsHeaders(LIVE, ALLOWED).Vary).toBe('Origin');
  });

  it('sends no allow-origin for an unlisted origin', () => {
    const h = corsHeaders('https://evil.example', ALLOWED);
    expect(h).not.toHaveProperty('Access-Control-Allow-Origin');
    expect(h.Vary).toBe('Origin');
  });

  it('fails closed when the secret is missing or empty, or there is no Origin', () => {
    expect(corsHeaders(LIVE, undefined)).not.toHaveProperty('Access-Control-Allow-Origin');
    expect(corsHeaders(LIVE, '')).not.toHaveProperty('Access-Control-Allow-Origin');
    expect(corsHeaders(null, ALLOWED)).not.toHaveProperty('Access-Control-Allow-Origin');
  });

  it('never sends a wildcard', () => {
    expect(corsHeaders('*', '*')['Access-Control-Allow-Origin']).toBeUndefined();
    expect(corsHeaders(LIVE, ALLOWED)['Access-Control-Allow-Origin']).not.toBe('*');
  });
});

describe('guard: functions use the shared helper', () => {
  const root = 'supabase/functions';
  const dirs = readdirSync(root, { withFileTypes: true })
    .filter((d) => d.isDirectory() && d.name !== '_shared' && existsSync(`${root}/${d.name}/index.ts`))
    .map((d) => d.name);

  it.each(dirs)('%s defines no CORS headers of its own', (name) => {
    const src = readFileSync(`${root}/${name}/index.ts`, 'utf8');
    expect(src).not.toMatch(/Access-Control-/i);
    if (['child-login', 'create-child', 'reset-child-password', 'use-recovery-code'].includes(name)) {
      expect(src).toContain('_shared/cors.ts');
    }
  });
});
