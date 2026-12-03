import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { IDLE_LIMIT_MS, createIdleWatcher, idleLimitFor, logOutEverywhere } from './session';

describe('config (PRD: 1-hour token, refresh rotation)', () => {
  const toml = readFileSync('supabase/config.toml', 'utf8');
  it('keeps a 1-hour access token', () => expect(toml).toMatch(/^jwt_expiry = 3600$/m));
  it('keeps refresh-token rotation on', () =>
    expect(toml).toMatch(/^enable_refresh_token_rotation = true$/m));
});

describe('idleLimitFor', () => {
  it('is 60 minutes for adult admin roles', () => {
    expect(IDLE_LIMIT_MS).toBe(60 * 60 * 1000);
    for (const r of ['council', 'operator']) expect(idleLimitFor(r)).toBe(IDLE_LIMIT_MS);
  });
  it('has no idle limit for other roles', () => {
    for (const r of ['student', 'parent', 'mentor', null, undefined])
      expect(idleLimitFor(r)).toBeNull();
  });
});

describe('createIdleWatcher', () => {
  it('signs out after the limit with no activity', () => {
    vi.useFakeTimers();
    const onIdle = vi.fn();
    createIdleWatcher(1000, onIdle);
    vi.advanceTimersByTime(999);
    expect(onIdle).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2);
    expect(onIdle).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });
  it('activity restarts the clock; stop cancels', () => {
    vi.useFakeTimers();
    const onIdle = vi.fn();
    const w = createIdleWatcher(1000, onIdle);
    vi.advanceTimersByTime(800);
    w.touch();
    vi.advanceTimersByTime(800);
    expect(onIdle).not.toHaveBeenCalled();
    w.stop();
    vi.advanceTimersByTime(5000);
    expect(onIdle).not.toHaveBeenCalled();
    vi.useRealTimers();
  });
});

describe('logOutEverywhere', () => {
  it('asks Supabase for a global sign-out, which revokes every refresh token', async () => {
    const signOut = vi.fn().mockResolvedValue({ error: null });
    await expect(logOutEverywhere({ auth: { signOut } } as never)).resolves.toBeUndefined();
    expect(signOut).toHaveBeenCalledWith({ scope: 'global' });
  });
  it('throws if the server refused, so the screen never claims success', async () => {
    const signOut = vi.fn().mockResolvedValue({ error: new Error('nope') });
    await expect(logOutEverywhere({ auth: { signOut } } as never)).rejects.toThrow('nope');
  });
});
