import { describe, expect, it } from 'vitest';
import { bootstrapAdmins, makeRecoveryCodes, hashCode } from './bootstrap-admin-lib.mjs';

function fakeClient(over = {}) {
  const calls = [];
  return {
    calls,
    operatorExists: async () => false,
    createAdminUser: async (email, name) => { calls.push(['create', email, name]); return `id-${email}`; },
    claimSeat: async (id, seat) => { calls.push(['seat', id, seat]); },
    storeRecoveryCodes: async (id, hashes) => { calls.push(['codes', id, hashes.length]); },
    ...over,
  };
}
const input = { operatorEmail: 'op+admin@example.invalid', deputyEmail: 'dep+admin@example.invalid' };

describe('T-026a bootstrap-admin logic', () => {
  it('refuses to run when an Operator already exists, and changes nothing', async () => {
    const c = fakeClient({ operatorExists: async () => true });
    await expect(bootstrapAdmins(c, input)).rejects.toThrow(/already exists/i);
    expect(c.calls).toHaveLength(0);
  });
  it('creates the Operator first, then the Deputy, each with ten recovery codes', async () => {
    const c = fakeClient();
    const out = await bootstrapAdmins(c, input);
    const kinds = c.calls.map((x) => x.slice(0, 1)[0] + ':' + (x[2] ?? ''));
    expect(c.calls[0][0]).toBe('create');
    expect(c.calls.findIndex((x) => x[0] === 'seat' && x[2] === 'operator')).toBeLessThan(
      c.calls.findIndex((x) => x[0] === 'create' && x[1] === input.deputyEmail));
    expect(kinds.filter((k) => k.startsWith('codes'))).toHaveLength(2);
    expect(out.operator.codes).toHaveLength(10);
    expect(out.deputy.codes).toHaveLength(10);
  });
  it('stores only hashes, never the codes themselves', async () => {
    const stored = [];
    const c = fakeClient({ storeRecoveryCodes: async (_id, h) => { stored.push(...h); } });
    const out = await bootstrapAdmins(c, input);
    for (const code of out.operator.codes) expect(stored).not.toContain(code);
    expect(stored).toContain(hashCode(out.operator.codes[0]));
  });
  it('needs two different emails', async () => {
    await expect(bootstrapAdmins(fakeClient(), { operatorEmail: 'a@example.invalid', deputyEmail: 'A@example.invalid' })).rejects.toThrow(/different/i);
  });
  it('rejects badly formed emails', async () => {
    await expect(bootstrapAdmins(fakeClient(), { operatorEmail: 'nope', deputyEmail: input.deputyEmail })).rejects.toThrow(/email/i);
  });
  it('recovery codes are 10 unique, long enough, and random', () => {
    const a = makeRecoveryCodes();
    const b = makeRecoveryCodes();
    expect(new Set(a).size).toBe(10);
    expect(a.every((x) => x.replace(/-/g, '').length >= 16)).toBe(true);
    expect(a).not.toEqual(b);
  });
});
