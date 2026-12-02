import { describe, expect, it, vi } from 'vitest';
import { defaultScope, purposes, revokeConsent, saveConsent } from './consent';

describe('consent client', () => {
  it('starts with only the account switch on', () => {
    expect(purposes).toEqual(['account', 'chat', 'leaderboard', 'photo', 'email_reminders', 'council']);
    expect(Object.entries(defaultScope).filter(([, on]) => on).map(([k]) => k)).toEqual(['account']);
  });
  it('sends the wording version and the scope', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: 'ok', error: null });
    expect(await saveConsent({ rpc } as never, 'kid-1', defaultScope)).toBe('ok');
    expect(rpc).toHaveBeenCalledWith('save_consent', { p_child: 'kid-1', p_version: 'draft-0', p_scope: defaultScope });
  });
  it('passes known server answers through and maps the rest to error', async () => {
    const no = { rpc: vi.fn().mockResolvedValue({ data: 'account_required', error: null }) };
    const odd = { rpc: vi.fn().mockResolvedValue({ data: 'weird', error: null }) };
    const bad = { rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'x' } }) };
    expect(await saveConsent(no as never, 'k', defaultScope)).toBe('account_required');
    expect(await saveConsent(odd as never, 'k', defaultScope)).toBe('error');
    expect(await saveConsent(bad as never, 'k', defaultScope)).toBe('error');
  });
  it('revokes through the server and reports failures', async () => {
    const ok = { rpc: vi.fn().mockResolvedValue({ data: 'ok', error: null }) };
    const bad = { rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'x' } }) };
    expect(await revokeConsent(ok as never, 'k')).toBe('ok');
    expect(ok.rpc).toHaveBeenCalledWith('revoke_consent', { p_child: 'k' });
    expect(await revokeConsent(bad as never, 'k')).toBe('error');
  });
});
