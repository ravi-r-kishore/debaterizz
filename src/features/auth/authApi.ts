// Data side of the login and sign-up forms: field checks, student login through the child-login Edge
// Function, and email or Google login for adults. Turns every failure into a plain message.
import type { SupabaseClient } from '@supabase/supabase-js';
import { authStrings as s } from './strings';

export type FieldErrors<K extends string> = Partial<Record<K, string>>;

export function validateStudentLogin(v: {
  username: string;
  password: string;
}): FieldErrors<'username' | 'password'> {
  const e: FieldErrors<'username' | 'password'> = {};
  if (!/^[a-z0-9_]{3,20}$/.test(v.username.trim().toLowerCase())) e.username = s.usernameInvalid;
  if (!v.password) e.password = s.passwordRequired;
  return e;
}

export function validateEmailLogin(v: {
  email: string;
  password: string;
}): FieldErrors<'email' | 'password'> {
  const e: FieldErrors<'email' | 'password'> = {};
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email.trim())) e.email = s.emailInvalid;
  if (!v.password) e.password = s.passwordRequired;
  return e;
}

/** One login box for everyone: an @ means an email account (parent, mentor, council, operator); otherwise a student username. */
export function loginKind(id: string): 'email' | 'student' {
  return id.includes('@') ? 'email' : 'student';
}

export function validateLogin(v: { id: string; password: string }): FieldErrors<'id' | 'password'> {
  const e: FieldErrors<'id' | 'password'> = {};
  const found =
    loginKind(v.id) === 'email'
      ? validateEmailLogin({ email: v.id, password: v.password })
      : validateStudentLogin({ username: v.id, password: v.password });
  const idError = 'email' in found ? found.email : 'username' in found ? found.username : undefined;
  if (idError) e.id = v.id.trim() === '' ? s.idRequired : idError;
  if (found.password) e.password = found.password;
  return e;
}

export function validateSignup(v: {
  code: string;
  name: string;
  declared: boolean;
}): FieldErrors<'code' | 'name' | 'declared'> {
  const e: FieldErrors<'code' | 'name' | 'declared'> = {};
  if (!/^[A-Za-z0-9]{10}$/.test(v.code.trim())) e.code = s.inviteInvalid;
  const name = v.name.trim();
  if (!name || name.length > 40) e.name = s.nameInvalid;
  if (!v.declared) e.declared = s.declarationNeeded;
  return e;
}

export interface LoginOutcome {
  ok: boolean;
  error?: string;
  captchaRequired?: boolean;
}

/** Students log in through the child-login function (lockout and captcha live on the server). */
export async function studentLogin(
  db: SupabaseClient,
  v: { username: string; password: string; captchaToken?: string },
): Promise<LoginOutcome> {
  const { data, error } = await db.functions.invoke('child-login', {
    body: { username: v.username, password: v.password, captchaToken: v.captchaToken },
  });
  if (!error && data?.session?.access_token && data.session.refresh_token) {
    const { error: setErr } = await db.auth.setSession({
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
    });
    return setErr ? { ok: false, error: s.loginFailed } : { ok: true };
  }
  // A non-2xx reply carries the server's plain message in the response body.
  let body: { error?: string; captchaRequired?: boolean } = {};
  try {
    body = (await (error as { context?: Response } | null)?.context?.json()) ?? {};
  } catch {
    // keep the generic message
  }
  return {
    ok: false,
    error: body.error ?? s.loginFailed,
    captchaRequired: body.captchaRequired === true,
  };
}

/** Parents, mentors and council log in with an email address. */
export async function adultLogin(
  db: SupabaseClient,
  v: { email: string; password: string },
): Promise<LoginOutcome> {
  const { error } = await db.auth.signInWithPassword({
    email: v.email.trim(),
    password: v.password,
  });
  return error ? { ok: false, error: s.loginFailed } : { ok: true };
}

/** Same answer whether or not the address has an account, so it cannot be used to look people up. */
export async function requestPasswordReset(
  db: SupabaseClient,
  email: string,
  redirectTo: string,
): Promise<void> {
  await db.auth.resetPasswordForEmail(email.trim(), { redirectTo });
}
