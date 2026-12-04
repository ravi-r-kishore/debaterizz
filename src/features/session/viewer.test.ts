import { describe, expect, it, vi } from 'vitest';
import { landingFor, loadViewer, postLoginPath, toShellRole } from './viewer';

describe('toShellRole', () => {
  it('keeps known roles and treats anything else as visitor', () => {
    for (const r of ['student', 'parent', 'mentor', 'council', 'operator']) {
      expect(toShellRole(r)).toBe(r);
    }
    expect(toShellRole(null)).toBe('visitor');
    expect(toShellRole('superuser')).toBe('visitor');
  });
});

describe('landingFor / postLoginPath', () => {
  it('sends operator and council to their consoles, others to /me', () => {
    expect(landingFor('operator')).toBe('/operator');
    expect(landingFor('council')).toBe('/council');
    for (const r of ['student', 'parent', 'mentor', 'visitor'] as const) {
      expect(landingFor(r)).toBe('/me');
    }
  });
  it('follows a same-site next path', () => {
    expect(postLoginPath('student', '/debates/1')).toBe('/debates/1');
  });
  it('ignores off-site or odd next values', () => {
    for (const bad of ['https://evil.example', '//evil.example', '/\\evil', '', null, undefined]) {
      expect(postLoginPath('parent', bad)).toBe('/me');
    }
  });
});

function fakeDb(opts: { userId?: string; role?: string; name?: string; email?: string }) {
  return {
    auth: {
      getSession: vi.fn().mockResolvedValue({
        data: {
          session: opts.userId
            ? { user: { id: opts.userId, email: opts.email, user_metadata: { role: 'operator' } } }
            : null,
        },
      }),
    },
    from: vi.fn().mockReturnValue({
      select: () => ({
        eq: () => ({
          maybeSingle: () =>
            Promise.resolve({ data: { role: opts.role, display_name: opts.name } }),
        }),
      }),
    }),
  };
}

function pendingDb(email: string, error: unknown = null) {
  return {
    auth: {
      getSession: vi
        .fn()
        .mockResolvedValue({ data: { session: { user: { id: 'g1', email } } } }),
    },
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve({ data: null, error }) }) }),
    }),
  };
}

describe('loadViewer: signed in with no profile yet (T-176)', () => {
  it('stays a visitor but reports the email as pending', async () => {
    const v = await loadViewer(pendingDb('g@example.test') as never);
    expect(v.role).toBe('visitor');
    expect(v.pendingEmail).toBe('g@example.test');
  });
  it('does not call a failed profile read "pending"', async () => {
    const v = await loadViewer(pendingDb('g@example.test', { message: 'boom' }) as never);
    expect(v.pendingEmail).toBeUndefined();
  });
});

describe('loadViewer', () => {
  it('is a visitor with no session', async () => {
    expect(await loadViewer(fakeDb({}) as never)).toEqual({ role: 'visitor', name: null });
  });
  it('reads the role from the profile row, never from user_metadata', async () => {
    const v = await loadViewer(fakeDb({ userId: 'u1', role: 'student', name: 'Asha' }) as never);
    expect(v).toEqual({ role: 'student', name: 'Asha' });
  });
  it('falls back to the email, then null, for the name', async () => {
    const v = await loadViewer(
      fakeDb({ userId: 'u1', role: 'parent', email: 'p@example.test' }) as never,
    );
    expect(v.name).toBe('p@example.test');
  });
});
