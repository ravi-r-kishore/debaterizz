// After registering, the parent sign-up page becomes one success card with "Add your child".
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const db = vi.hoisted(() => ({
  rpc: vi.fn(async () => ({ data: 'ok', error: null })),
  auth: {
    refreshSession: vi.fn(async () => ({})),
    getSession: vi.fn(async () => ({ data: { session: null } })),
    signInWithOAuth: vi.fn(),
  },
}));
vi.mock('../../lib/supabase', () => ({ getSupabase: () => db }));

import { SignupPage } from './pages';

afterEach(cleanup);

describe('parent sign-up after registering', () => {
  it('replaces the form with a success card and an Add your child button', async () => {
    render(
      <MemoryRouter initialEntries={['/signup?as=parent']}>
        <SignupPage />
      </MemoryRouter>,
    );
    fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'Test Parent' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Register' }));
    expect(await screen.findByRole('heading', { level: 1, name: /You’re registered/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Register' })).toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.getByRole('link', { name: 'Add your child' }).getAttribute('href')).toBe('/parent/add-child');
    expect(db.auth.refreshSession).toHaveBeenCalled();
  });
});
