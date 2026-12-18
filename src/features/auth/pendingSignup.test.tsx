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

describe('signup after a Google or Microsoft return (T-176)', () => {
  it('says who is signed in and what is left to do', async () => {
    viewerMock.pending = 'g@example.test';
    at(<SignupPage />);
    const status = await screen.findByRole('status');
    expect(status.textContent).toBe('Signed in as g@example.test. Enter your name and tick the box to finish.');
    expect(screen.queryByRole('button', { name: 'Continue with Google' })).toBeNull();
    expect(screen.getByRole('heading', { level: 1, name: 'Finish your parent account' })).toBeTruthy();
    // The header already has Log out; the form does not repeat it.
    expect(screen.queryByRole('button', { name: 'Log out' })).toBeNull();
  });
  it('shows nothing extra for a plain visitor', async () => {
    at(<SignupPage />, '/signup?as=parent');
    expect(await screen.findByRole('button', { name: 'Continue with Google' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Log out' })).toBeNull();
  });
  it('shows a clear message when the OAuth return carries an error (query)', async () => {
    at(<SignupPage />, '/signup?error=access_denied&error_description=User+cancelled');
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Sign-in did not finish');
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
    expect(screen.getByRole('link', { name: 'Finish sign-up' }).getAttribute('href')).toBe('/signup?as=parent');
  });
});
