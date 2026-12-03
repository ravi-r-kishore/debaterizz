// T-026b: set-password and recovery page. Written before the code.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { SupabaseClient } from '@supabase/supabase-js';
import { SetPasswordPage } from './setPasswordPage';
import { passwordProblem, destinationForRole } from './setPassword';

afterEach(cleanup);

const GOOD = 'a-long-passphrase-1';

function fakeDb(opts: { session: boolean; role?: string; updateError?: boolean }) {
  const updateUser = vi.fn(async () =>
    opts.updateError ? { error: { message: 'secret-detail' } } : { error: null },
  );
  const db = {
    auth: {
      getSession: vi.fn(async () => ({
        data: { session: opts.session ? { user: { id: 'u1' } } : null },
      })),
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
      updateUser,
    },
    from: vi.fn(() => ({
      select: () => ({
        eq: () => ({ maybeSingle: async () => ({ data: { role: opts.role ?? 'parent' } }) }),
      }),
    })),
  } as unknown as SupabaseClient;
  return { db, updateUser };
}

function renderPage(db: SupabaseClient) {
  return render(
    <MemoryRouter initialEntries={['/set-password']}>
      <Routes>
        <Route path="/set-password" element={<SetPasswordPage db={db} />} />
        <Route path="/me" element={<p>student home</p>} />
        <Route path="/enrol-authenticator" element={<p>enrol page</p>} />
        <Route path="/forgot-password" element={<p>forgot page</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

function fill(a: string, b: string) {
  fireEvent.change(screen.getByLabelText('New password'), { target: { value: a } });
  fireEvent.change(screen.getByLabelText('Type it again'), { target: { value: b } });
  fireEvent.click(screen.getByRole('button', { name: 'Save password' }));
}

describe('password rules', () => {
  it('needs 12 characters', () => {
    expect(passwordProblem('short', 'short')).toBeDefined();
    expect(passwordProblem(GOOD, GOOD)).toBeUndefined();
  });
  it('refuses a mismatch', () => {
    expect(passwordProblem(GOOD, GOOD + 'x')).toBeDefined();
  });
  it('sends adult admins to enrol the authenticator and others to /me', () => {
    expect(destinationForRole('council')).toBe('/enrol-authenticator');
    expect(destinationForRole('operator')).toBe('/enrol-authenticator');
    expect(destinationForRole('parent')).toBe('/me');
    expect(destinationForRole(null)).toBe('/me');
  });
});

describe('set-password page', () => {
  it('shows the expired-link message without a session', async () => {
    const { db } = fakeDb({ session: false });
    renderPage(db);
    expect(await screen.findByText(/link has expired/i, {}, { timeout: 4000 })).toBeTruthy();
    expect(screen.getByRole('link', { name: /new link/i })).toBeTruthy();
    expect(screen.queryByLabelText('New password')).toBeNull();
  });

  it('refuses short and mismatched passwords without calling the server', async () => {
    const { db, updateUser } = fakeDb({ session: true });
    renderPage(db);
    await screen.findByLabelText('New password');
    fill('short', 'short');
    expect(screen.getAllByRole('alert').length).toBeGreaterThan(0);
    fill(GOOD, GOOD + 'x');
    expect(updateUser).not.toHaveBeenCalled();
  });

  it('saves once and sends a council member to enrol the authenticator', async () => {
    const { db, updateUser } = fakeDb({ session: true, role: 'council' });
    renderPage(db);
    await screen.findByLabelText('New password');
    fill(GOOD, GOOD);
    expect(await screen.findByText('enrol page')).toBeTruthy();
    expect(updateUser).toHaveBeenCalledTimes(1);
    expect(updateUser).toHaveBeenCalledWith({ password: GOOD });
  });

  it('sends everyone else to /me', async () => {
    const { db } = fakeDb({ session: true, role: 'parent' });
    renderPage(db);
    await screen.findByLabelText('New password');
    fill(GOOD, GOOD);
    expect(await screen.findByText('student home')).toBeTruthy();
  });

  it('logs nothing containing the password or server detail', async () => {
    const spies = (['log', 'info', 'warn', 'error'] as const).map((m) =>
      vi.spyOn(console, m).mockImplementation(() => {}),
    );
    const { db } = fakeDb({ session: true, updateError: true });
    renderPage(db);
    await screen.findByLabelText('New password');
    fill(GOOD, GOOD);
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/could not/i));
    const logged = JSON.stringify(spies.flatMap((s) => s.mock.calls));
    expect(logged).not.toContain(GOOD);
    expect(logged).not.toContain('secret-detail');
    expect(document.body.textContent).not.toContain('secret-detail');
    spies.forEach((s) => s.mockRestore());
  });
});
