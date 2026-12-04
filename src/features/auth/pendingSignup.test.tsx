import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const viewerMock = vi.hoisted(() => ({
  pending: undefined as string | undefined,
}));
vi.mock('../session/viewer', async (orig) => ({
  ...(await orig<typeof import('../session/viewer')>()),
  loadViewer: vi.fn(async () => ({ role: 'visitor', name: null, pendingEmail: viewerMock.pending })),
}));

import { LoginPage, SignupPage } from './pages';

afterEach(() => {
  cleanup();
  viewerMock.pending = undefined;
});

const at = (el: JSX.Element, url = '/signup') =>
  render(<MemoryRouter initialEntries={[url]}>{el}</MemoryRouter>);

describe('signup after a Google return (T-176)', () => {
  it('says who is signed in and what is left to do', async () => {
    viewerMock.pending = 'g@example.test';
    at(<SignupPage />);
    const status = await screen.findByRole('status');
    expect(status.textContent).toBe(
      'Signed in with Google as g@example.test. Enter your invite code and your name to finish.',
    );
    expect(
      (screen.getByRole('button', { name: 'Signed in with Google' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(screen.getByRole('button', { name: 'Log out' })).toBeTruthy();
  });
  it('shows nothing extra for a plain visitor', async () => {
    at(<SignupPage />);
    expect(await screen.findByRole('button', { name: 'Continue with Google' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Log out' })).toBeNull();
  });
  it('shows a clear message when the OAuth return carries an error (query)', async () => {
    at(<SignupPage />, '/signup?error=access_denied&error_description=User+cancelled');
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Google sign-in did not finish');
    expect(alert.textContent).toContain('User cancelled');
  });
  it('shows the same message for an error in the URL hash', async () => {
    window.location.hash = '#error=server_error&error_description=Database+error';
    at(<SignupPage />);
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Database error');
    window.location.hash = '';
  });
  it('shows the pending status on the login page too', async () => {
    viewerMock.pending = 'g@example.test';
    at(<LoginPage />, '/login');
    expect((await screen.findByRole('status')).textContent).toContain('g@example.test');
    expect(screen.getByRole('link', { name: 'Finish sign-up' }).getAttribute('href')).toBe('/signup');
  });
});
