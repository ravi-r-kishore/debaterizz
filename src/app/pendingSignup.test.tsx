import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppRoutes } from './App';
import { signInStrings } from './signInStrings';

afterEach(cleanup);

function at(path: string, pendingEmail?: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes
        viewer="visitor"
        ready
        account={{ name: null, pendingEmail, onLogOut: () => {} }}
      />
    </MemoryRouter>,
  );
}

describe('Google user with no profile yet (T-176)', () => {
  it('is sent to /signup from a page that needs an account', async () => {
    at('/debates', 'g@example.test');
    expect(await screen.findByRole('heading', { name: 'Create a parent account' })).toBeTruthy();
  });
  it('still sees the log-in prompt as a plain visitor', async () => {
    at('/debates');
    expect(await screen.findByRole('heading', { name: signInStrings.title })).toBeTruthy();
  });
  it('sees their email and Finish sign-up in the header instead of Log in', async () => {
    at('/about', 'g@example.test');
    const group = await screen.findByRole('group', { name: 'Your account' });
    expect(within(group).getByText('g@example.test')).toBeTruthy();
    const finish = within(group).getByRole('link', { name: 'Finish sign-up' });
    expect(finish.getAttribute('href')).toBe('/signup?as=parent');
    expect(within(group).getByRole('button', { name: 'Log out' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Log in' })).toBeNull();
  });
});
