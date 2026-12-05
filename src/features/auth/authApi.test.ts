import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  adultLogin,
  studentLogin,
  validateEmailLogin,
  validateSignup,
  validateStudentLogin,
} from './authApi';

describe('validators', () => {
  it('student login', () => {
    expect(validateStudentLogin({ username: 'asha_1', password: 'x' })).toEqual({});
    expect(Object.keys(validateStudentLogin({ username: 'a', password: '' })).sort()).toEqual([
      'password',
      'username',
    ]);
  });
  it('email login', () => {
    expect(validateEmailLogin({ email: 'a@b.co', password: 'x' })).toEqual({});
    expect(validateEmailLogin({ email: 'nope', password: '' }).email).toBeDefined();
  });
  it('signup needs ten-character code, name and declaration', () => {
    expect(validateSignup({ code: 'ABCDEFGH12', name: 'Mira', declared: true })).toEqual({});
    expect(
      Object.keys(validateSignup({ code: 'short', name: '', declared: false })).sort(),
    ).toEqual(['code', 'declared', 'name']);
  });
});

describe('studentLogin', () => {
  it('sets the session on success', async () => {
    const setSession = vi.fn().mockResolvedValue({ error: null });
    const db = {
      functions: {
        invoke: vi.fn().mockResolvedValue({
          data: { session: { access_token: 'a', refresh_token: 'r' } },
          error: null,
        }),
      },
      auth: { setSession },
    } as unknown as SupabaseClient;
    expect(await studentLogin(db, { username: 'asha', password: 'pw' })).toEqual({ ok: true });
    expect(setSession).toHaveBeenCalledWith({ access_token: 'a', refresh_token: 'r' });
  });
  it('passes on the server message and captcha flag', async () => {
    const context = {
      json: async () => ({ error: 'Wrong username or password.', captchaRequired: true }),
    };
    const db = {
      functions: { invoke: vi.fn().mockResolvedValue({ data: null, error: { context } }) },
      auth: { setSession: vi.fn() },
    } as unknown as SupabaseClient;
    expect(await studentLogin(db, { username: 'asha', password: 'pw' })).toEqual({
      ok: false,
      error: 'Wrong username or password.',
      captchaRequired: true,
    });
  });
  it('falls back to a plain message when the reply is unreadable', async () => {
    const db = {
      functions: { invoke: vi.fn().mockResolvedValue({ data: null, error: new Error('x') }) },
      auth: { setSession: vi.fn() },
    } as unknown as SupabaseClient;
    const r = await studentLogin(db, { username: 'asha', password: 'pw' });
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/did not work/);
  });
});

describe('adultLogin', () => {
  it('never reveals why it failed', async () => {
    const db = {
      auth: {
        signInWithPassword: vi
          .fn()
          .mockResolvedValue({ error: { message: 'Email not confirmed' } }),
      },
    } as unknown as SupabaseClient;
    const r = await adultLogin(db, { email: 'a@b.co', password: 'x' });
    expect(r).toEqual({ ok: false, error: expect.stringMatching(/did not work/) });
  });
});

import { loginKind, validateLogin } from './authApi';

describe('one login box (Ravi, 2026-12-05)', () => {
  it('an @ means an email account; anything else is a student username', () => {
    expect(loginKind('parent@example.invalid')).toBe('email');
    expect(loginKind('  Test_Junior ')).toBe('student');
    expect(loginKind('')).toBe('student');
  });
  it('checks the field the way its kind needs', () => {
    expect(validateLogin({ id: 'ab', password: 'x' }).id).toBeTruthy();
    expect(validateLogin({ id: 'test_junior', password: 'x' })).toEqual({});
    expect(validateLogin({ id: 'nobody@', password: 'x' }).id).toBeTruthy();
    expect(validateLogin({ id: 'p@example.invalid', password: '' }).password).toBeTruthy();
    expect(validateLogin({ id: 'p@example.invalid', password: 'x' })).toEqual({});
  });
});
