// T-026c: authenticator enrolment and verify pages, and the guard that sends aal1 admins there.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { SupabaseClient } from '@supabase/supabase-js';
import { safeNext, validCode } from './mfa';
import { AdminGuard, EnrolAuthenticatorPage, VerifyAuthenticatorPage } from './pages';

afterEach(cleanup);

interface Opts {
  role?: string | null;
  level?: 'aal1' | 'aal2';
  next?: 'aal1' | 'aal2';
  verifyFails?: boolean;
  factors?: { id: string }[];
  bypass?: boolean | 'error';
}

function fakeDb(o: Opts = {}) {
  let level: 'aal1' | 'aal2' = o.level ?? 'aal1';
  const challengeAndVerify = vi.fn(async () => {
    if (o.verifyFails) return { error: { message: 'raw-server-detail 3 tries left' } };
    level = 'aal2';
    return { error: null };
  });
  const enroll = vi.fn(async () => ({
    data: {
      id: 'f1',
      totp: { qr_code: 'data:image/svg+xml;utf8,<svg/>', secret: 'ABCDSECRET', uri: 'otpauth://x' },
    },
    error: null,
  }));
  const rpc = vi.fn(async () =>
    o.bypass === 'error'
      ? { data: null, error: { message: 'nope' } }
      : { data: o.bypass === true, error: null },
  );
  const db = {
    rpc,
    auth: {
      getSession: vi.fn(async () => ({
        data: { session: o.role === null ? null : { user: { id: 'u1' } } },
      })),
      mfa: {
        getAuthenticatorAssuranceLevel: vi.fn(async () => ({
          data: { currentLevel: level, nextLevel: o.next ?? 'aal1' },
        })),
        enroll,
        challengeAndVerify,
        listFactors: vi.fn(async () => ({ data: { totp: o.factors ?? [{ id: 'f1' }] } })),
      },
    },
    from: vi.fn(() => ({
      select: () => ({
        eq: () => ({ maybeSingle: async () => ({ data: { role: o.role ?? 'council' } }) }),
      }),
    })),
  } as unknown as SupabaseClient;
  return { db, challengeAndVerify, enroll, rpc };
}

function app(db: SupabaseClient, start: string) {
  return render(
    <MemoryRouter initialEntries={[start]}>
      <Routes>
        <Route element={<AdminGuard db={db} />}>
          <Route path="/council/today" element={<p>council page</p>} />
          <Route path="/operator" element={<p>operator page</p>} />
        </Route>
        <Route path="/enrol-authenticator" element={<EnrolAuthenticatorPage db={db} />} />
        <Route path="/verify-authenticator" element={<VerifyAuthenticatorPage db={db} />} />
        <Route path="/login" element={<p>login page</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('helpers', () => {
  it('accepts only six digits', () => {
    expect(validCode('123456')).toBe(true);
    expect(validCode('12345')).toBe(false);
    expect(validCode('12345a')).toBe(false);
  });
  it('only follows paths on this site', () => {
    expect(safeNext('/operator')).toBe('/operator');
    expect(safeNext('//evil.example')).toBe('/');
    expect(safeNext('https://evil.example')).toBe('/');
    expect(safeNext(null)).toBe('/');
  });
});

describe('guard', () => {
  it('sends an aal1 admin with no factor to enrol, remembering the page', async () => {
    const { db } = fakeDb({ role: 'council', level: 'aal1', next: 'aal1' });
    app(db, '/council/today');
    expect(await screen.findByRole('heading', { name: /set up your authenticator/i })).toBeTruthy();
  });
  it('sends an aal1 admin with a factor to verify', async () => {
    const { db } = fakeDb({ role: 'operator', level: 'aal1', next: 'aal2' });
    app(db, '/operator');
    expect(await screen.findByRole('heading', { name: /enter your code/i })).toBeTruthy();
  });
  it('lets an aal2 admin through', async () => {
    const { db } = fakeDb({ role: 'council', level: 'aal2', next: 'aal2' });
    app(db, '/council/today');
    expect(await screen.findByText('council page')).toBeTruthy();
  });
  it('never sends a non-admin to these pages', async () => {
    const { db } = fakeDb({ role: 'parent' });
    app(db, '/council/today');
    expect(await screen.findByText('council page')).toBeTruthy();
  });
  it('does not redirect a signed-out visitor to the authenticator pages', async () => {
    const { db } = fakeDb({ role: null });
    app(db, '/council/today');
    expect(await screen.findByText('council page')).toBeTruthy();
  });
});

describe('test-only bypass (T-177)', () => {
  it('lets a council account through when the database says bypass', async () => {
    const { db, rpc } = fakeDb({ role: 'council', level: 'aal1', next: 'aal1', bypass: true });
    app(db, '/council/today');
    expect(await screen.findByText('council page')).toBeTruthy();
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith('test_mfa_bypass');
  });
  it('still redirects when bypass is false', async () => {
    const { db } = fakeDb({ role: 'council', level: 'aal1', next: 'aal1', bypass: false });
    app(db, '/council/today');
    expect(await screen.findByRole('heading', { name: /set up your authenticator/i })).toBeTruthy();
  });
  it('still redirects when the bypass call errors', async () => {
    const { db } = fakeDb({ role: 'operator', level: 'aal1', next: 'aal2', bypass: 'error' });
    app(db, '/operator');
    expect(await screen.findByRole('heading', { name: /enter your code/i })).toBeTruthy();
  });
});

describe('enrol page', () => {
  it('shows the QR and the manual key, then verifies and goes back to the asked-for page', async () => {
    const { db, challengeAndVerify } = fakeDb({ role: 'council' });
    app(db, '/enrol-authenticator?next=/operator');
    expect(await screen.findByText('ABCDSECRET')).toBeTruthy();
    expect(screen.getByRole('img', { name: /qr code/i }).getAttribute('src')).toMatch(
      /^data:image/,
    );
    fireEvent.change(screen.getByLabelText('6-digit code'), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: 'Check code' }));
    expect(await screen.findByText('operator page')).toBeTruthy();
    expect(challengeAndVerify).toHaveBeenCalledWith({ factorId: 'f1', code: '123456' });
    expect(screen.queryByText('ABCDSECRET')).toBeNull();
  });
  it('refuses a malformed code without calling the server', async () => {
    const { db, challengeAndVerify } = fakeDb({ role: 'council' });
    app(db, '/enrol-authenticator');
    await screen.findByText('ABCDSECRET');
    fireEvent.change(screen.getByLabelText('6-digit code'), { target: { value: '12' } });
    fireEvent.click(screen.getByRole('button', { name: 'Check code' }));
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(challengeAndVerify).not.toHaveBeenCalled();
  });
  it('is not shown to non-admins', async () => {
    const { db, enroll } = fakeDb({ role: 'parent' });
    app(db, '/enrol-authenticator');
    await waitFor(() => expect(screen.queryByText('ABCDSECRET')).toBeNull());
    expect(enroll).not.toHaveBeenCalled();
  });
});

describe('verify page', () => {
  it('reaches the asked-for page with the right code', async () => {
    const { db } = fakeDb({ role: 'council', next: 'aal2' });
    app(db, '/verify-authenticator?next=/council/today');
    fireEvent.change(await screen.findByLabelText('6-digit code'), { target: { value: '654321' } });
    fireEvent.click(screen.getByRole('button', { name: 'Check code' }));
    expect(await screen.findByText('council page')).toBeTruthy();
  });
  it('shows plain text for a wrong code and leaks nothing from the server', async () => {
    const { db } = fakeDb({ role: 'council', next: 'aal2', verifyFails: true });
    app(db, '/verify-authenticator');
    fireEvent.change(await screen.findByLabelText('6-digit code'), { target: { value: '000000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Check code' }));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(/did not work/i);
    expect(document.body.textContent).not.toMatch(/raw-server-detail|tries left/);
  });
  it('is not shown to non-admins', async () => {
    const { db } = fakeDb({ role: 'parent' });
    app(db, '/verify-authenticator');
    await waitFor(() => expect(screen.queryByLabelText('6-digit code')).toBeNull());
  });
});

describe('recovery code on the verify page', () => {
  function withInvoke(result: { error: unknown }) {
    const f = fakeDb({ role: 'operator', level: 'aal1', next: 'aal2' });
    const invoke = vi.fn(async () => result);
    (f.db as unknown as { functions: unknown }).functions = { invoke };
    return { ...f, invoke };
  }
  async function open(db: SupabaseClient, code: string) {
    app(db, '/verify-authenticator?next=/operator');
    fireEvent.click(await screen.findByRole('button', { name: /lost your authenticator/i }));
    fireEvent.change(screen.getByLabelText(/recovery code/i), { target: { value: code } });
    fireEvent.click(screen.getByRole('button', { name: /use recovery code/i }));
  }
  it('sends the code to the function, then goes to enrol a new authenticator', async () => {
    const { db, invoke } = withInvoke({ error: null });
    await open(db, 'abcd-efgh-jkmn-pqrs');
    await waitFor(() =>
      expect(invoke).toHaveBeenCalledWith('use-recovery-code', {
        body: { code: 'abcd-efgh-jkmn-pqrs' },
      }),
    );
    expect(await screen.findByRole('heading', { name: /set up your authenticator/i })).toBeTruthy();
  });
  it('shows plain text and no server detail when the code fails', async () => {
    const { db } = withInvoke({ error: { message: 'raw-server-detail' } });
    await open(db, 'abcd-efgh-jkmn-pqrs');
    expect(await screen.findByText(/did not work/i)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/raw-server-detail/);
  });
  it('does not call the function for a badly shaped code', async () => {
    const { db, invoke } = withInvoke({ error: null });
    await open(db, 'short');
    expect(await screen.findByText(/does not look like/i)).toBeTruthy();
    expect(invoke).not.toHaveBeenCalled();
  });
});
