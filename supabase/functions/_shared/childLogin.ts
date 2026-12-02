// T-023: logic for the child-login function (Deno and Node safe; outside calls go through `deps`).
// Failures are counted per username text, whether or not that user exists, so an attacker learns
// nothing about which usernames are real. Wrong password and unknown user give the same answer.
import { childEmail } from './createChild.ts';

export const CAPTCHA_AFTER = 3;
export const LOCK_AFTER = 6;
export const LOCK_MINUTES = 15;

export type ChildLoginDeps = {
  /** Failures for this username in the last LOCK_MINUTES. */
  recentFailures(username: string): Promise<number>;
  recordFailure(username: string): Promise<void>;
  clearFailures(username: string): Promise<void>;
  verifyCaptcha(token: string): Promise<boolean>;
  /** Returns the session on success, null on any failure (unknown user and wrong password alike). */
  signIn(email: string, password: string): Promise<unknown | null>;
};

export type ChildLoginResult =
  | { status: 200; session: unknown }
  | { status: 401; error: string; captchaRequired?: true }
  | { status: 429; error: string };

const WRONG = 'Wrong username or password.';

export async function childLogin(deps: ChildLoginDeps, raw: unknown): Promise<ChildLoginResult> {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const username = typeof r.username === 'string' ? r.username.trim().toLowerCase() : '';
  const password = typeof r.password === 'string' ? r.password : '';
  const captchaToken = typeof r.captchaToken === 'string' ? r.captchaToken : '';
  if (!/^[a-z0-9_]{3,20}$/.test(username) || password.length < 1 || password.length > 72) {
    return { status: 401, error: WRONG };
  }

  const failures = await deps.recentFailures(username);
  if (failures >= LOCK_AFTER) {
    return { status: 429, error: `Too many tries. Please wait ${LOCK_MINUTES} minutes and try again.` };
  }
  if (failures >= CAPTCHA_AFTER) {
    if (captchaToken === '') return { status: 401, error: WRONG, captchaRequired: true };
    if (!(await deps.verifyCaptcha(captchaToken))) {
      await deps.recordFailure(username);
      return { status: 401, error: WRONG, captchaRequired: true };
    }
  }

  const session = await deps.signIn(childEmail(username), password);
  if (session === null) {
    await deps.recordFailure(username);
    return failures + 1 >= CAPTCHA_AFTER ? { status: 401, error: WRONG, captchaRequired: true } : { status: 401, error: WRONG };
  }
  await deps.clearFailures(username);
  return { status: 200, session };
}
