import { describe, expect, it, vi } from 'vitest';
import { childLogin, LOCK_AFTER, CAPTCHA_AFTER, type ChildLoginDeps } from './childLogin';

function deps(over: Partial<ChildLoginDeps> = {}): ChildLoginDeps {
  return {
    recentFailures: vi.fn().mockResolvedValue(0),
    recordFailure: vi.fn().mockResolvedValue(undefined),
    clearFailures: vi.fn().mockResolvedValue(undefined),
    verifyCaptcha: vi.fn().mockResolvedValue(true),
    signIn: vi.fn().mockResolvedValue({ session: 'S' }),
    isActive: vi.fn().mockResolvedValue(true),
    endSession: vi.fn().mockResolvedValue(undefined),
    ...over,
  };
}
const body = { username: 'Test_Kid9', password: 'longenough1' };

describe('childLogin', () => {
  it('refuses a child whose parent has not consented, and ends the session it just made', async () => {
    const d = deps({ isActive: vi.fn().mockResolvedValue(false) });
    const r = await childLogin(d, body);
    expect(r.status).toBe(403);
    expect(JSON.stringify(r)).not.toContain('"session"');
    expect(d.endSession).toHaveBeenCalledWith({ session: 'S' });
  });
  it('does not check consent when the password is wrong', async () => {
    const d = deps({ signIn: vi.fn().mockResolvedValue(null) });
    await childLogin(d, body);
    expect(d.isActive).not.toHaveBeenCalled();
  });
  it('signs in with the internal address and clears old failures', async () => {
    const d = deps();
    expect(await childLogin(d, body)).toEqual({ status: 200, session: { session: 'S' } });
    expect(d.signIn).toHaveBeenCalledWith('test_kid9@children.debaterizz.invalid', 'longenough1');
    expect(d.clearFailures).toHaveBeenCalledWith('test_kid9');
  });
  it('gives identical answers for a wrong password and an unknown user', async () => {
    const wrong = deps({ signIn: vi.fn().mockResolvedValue(null) });
    const unknown = deps({ signIn: vi.fn().mockResolvedValue(null) });
    const a = await childLogin(wrong, body);
    const b = await childLogin(unknown, { username: 'nobody_here', password: 'whatever12' });
    expect(a).toEqual(b);
    expect(a.status).toBe(401);
    expect(wrong.recordFailure).toHaveBeenCalledWith('test_kid9');
  });
  it('treats malformed input the same as a failed login', async () => {
    const d = deps();
    expect((await childLogin(d, { username: 'a@b.com', password: 'x' })).status).toBe(401);
    expect((await childLogin(d, null)).status).toBe(401);
    expect(d.signIn).not.toHaveBeenCalled();
  });
  it('asks for the captcha after the threshold, whether or not the user exists', async () => {
    const d = deps({ recentFailures: vi.fn().mockResolvedValue(CAPTCHA_AFTER), signIn: vi.fn().mockResolvedValue(null) });
    expect(await childLogin(d, body)).toEqual({ status: 401, error: 'Wrong username or password.', captchaRequired: true });
    expect(d.signIn).not.toHaveBeenCalled();
  });
  it('refuses when the captcha is wrong, and counts it as a failure', async () => {
    const d = deps({ recentFailures: vi.fn().mockResolvedValue(CAPTCHA_AFTER), verifyCaptcha: vi.fn().mockResolvedValue(false) });
    const r = await childLogin(d, { ...body, captchaToken: 'bad' });
    expect(r.status).toBe(401);
    expect(d.signIn).not.toHaveBeenCalled();
    expect(d.recordFailure).toHaveBeenCalled();
  });
  it('accepts a good captcha and signs in', async () => {
    const d = deps({ recentFailures: vi.fn().mockResolvedValue(CAPTCHA_AFTER) });
    expect((await childLogin(d, { ...body, captchaToken: 'ok' })).status).toBe(200);
  });
  it('locks after 6 failures, even with the right password and captcha', async () => {
    const d = deps({ recentFailures: vi.fn().mockResolvedValue(LOCK_AFTER) });
    const r = await childLogin(d, { ...body, captchaToken: 'ok' });
    expect(r.status).toBe(429);
    expect(d.signIn).not.toHaveBeenCalled();
  });
  it('uses the documented thresholds', () => {
    expect(CAPTCHA_AFTER).toBe(3);
    expect(LOCK_AFTER).toBe(6);
  });
});
