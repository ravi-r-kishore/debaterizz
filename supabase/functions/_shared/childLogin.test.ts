import { describe, expect, it, vi } from 'vitest';
import { childLogin, LOCK_AFTER, LOCK_MINUTES, CAPTCHA_AFTER, type ChildLoginDeps } from './childLogin';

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
  it('runs the whole sequence: captcha from the 3rd wrong password, lock after the 6th, same text throughout', async () => {
    // A small in-memory failure log that behaves like the database functions.
    let failures = 0;
    const d = deps({
      recentFailures: vi.fn(async () => failures),
      recordFailure: vi.fn(async () => {
        failures += 1;
      }),
      signIn: vi.fn().mockResolvedValue(null),
      verifyCaptcha: vi.fn().mockResolvedValue(true),
    });
    const answers: Awaited<ReturnType<typeof childLogin>>[] = [];
    for (let i = 0; i < 6; i++) {
      // From the 4th try the page has the captcha token, as it does after captchaRequired comes back.
      answers.push(await childLogin(d, i >= 3 ? { ...body, captchaToken: 'ok' } : body));
    }
    expect(answers.map((a) => a.status)).toEqual([401, 401, 401, 401, 401, 401]);
    expect(answers.map((a) => 'captchaRequired' in a)).toEqual([false, false, true, true, true, true]);
    expect(new Set(answers.map((a) => (a as { error: string }).error))).toEqual(new Set(['Wrong username or password.']));
    const locked = await childLogin(d, { ...body, captchaToken: 'ok' });
    expect(locked.status).toBe(429);
    expect(d.signIn).toHaveBeenCalledTimes(6);
  });
  it('is not locked at 5 failures', async () => {
    const d = deps({ recentFailures: vi.fn().mockResolvedValue(LOCK_AFTER - 1) });
    expect((await childLogin(d, { ...body, captchaToken: 'ok' })).status).toBe(200);
  });
  it('gives the same lock answer for a name that does not exist', async () => {
    const d = deps({ recentFailures: vi.fn().mockResolvedValue(LOCK_AFTER), signIn: vi.fn().mockResolvedValue(null) });
    const a = await childLogin(d, body);
    const b = await childLogin(d, { username: 'nobody_here', password: 'whatever12' });
    expect(a).toEqual(b);
  });
  it('uses the documented thresholds', () => {
    expect(LOCK_MINUTES).toBe(15);
    expect(CAPTCHA_AFTER).toBe(3);
    expect(LOCK_AFTER).toBe(6);
  });
});
