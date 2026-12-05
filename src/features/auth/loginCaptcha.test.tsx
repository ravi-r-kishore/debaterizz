import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const studentLogin = vi.fn();
vi.mock('./authApi', async (orig) => ({
  ...(await orig<typeof import('./authApi')>()),
  studentLogin: (...a: unknown[]) => studentLogin(...a),
}));
vi.mock('../../lib/supabase', () => ({ getSupabase: () => ({}) }));
vi.mock('../session/viewer', () => ({
  loadViewer: async () => ({ role: 'visitor' }),
  postLoginPath: () => '/me',
}));

import { LoginPage } from './pages';

const renderWidget = vi.fn();
const reset = vi.fn();
let onToken: ((t: string) => void) | undefined;

beforeEach(() => {
  studentLogin.mockReset();
  renderWidget.mockReset();
  reset.mockReset();
  onToken = undefined;
  renderWidget.mockImplementation((_el: unknown, o: { callback: (t: string) => void }) => {
    onToken = o.callback;
    return 'w1';
  });
  (window as unknown as { turnstile: unknown }).turnstile = {
    render: renderWidget,
    reset,
    remove: vi.fn(),
  };
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  delete (window as unknown as { turnstile?: unknown }).turnstile;
});

function submit() {
  fireEvent.change(screen.getByLabelText('Username or email'), { target: { value: 'sample_kid' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'wrong-pass' } });
  fireEvent.click(screen.getByRole('button', { name: 'Log in' }));
}

describe('student login captcha (T-181)', () => {
  it('shows no check until the server asks for one', () => {
    vi.stubEnv('VITE_TURNSTILE_SITE_KEY', 'site-key');
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );
    expect(renderWidget).not.toHaveBeenCalled();
  });
  it('shows the box, sends the token on the next try and resets after a failure', async () => {
    vi.stubEnv('VITE_TURNSTILE_SITE_KEY', 'site-key');
    studentLogin.mockResolvedValue({ ok: false, error: 'Wrong', captchaRequired: true });
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );
    submit();
    await waitFor(() => expect(renderWidget).toHaveBeenCalled());
    expect(renderWidget.mock.calls[0]![1].sitekey).toBe('site-key');
    act(() => onToken!('tok-1'));
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }));
    await waitFor(() => expect(studentLogin).toHaveBeenCalledTimes(2));
    expect(studentLogin.mock.calls[1]![1]).toMatchObject({ captchaToken: 'tok-1' });
    await waitFor(() => expect(reset).toHaveBeenCalled());
  });
  it('without a site key says to wait 15 minutes', async () => {
    vi.stubEnv('VITE_TURNSTILE_SITE_KEY', '');
    studentLogin.mockResolvedValue({ ok: false, error: 'Wrong', captchaRequired: true });
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );
    submit();
    await screen.findByText('Please wait 15 minutes and try again.');
    expect(renderWidget).not.toHaveBeenCalled();
    expect(screen.queryByText(/finish the check/)).toBeNull();
  });
});
