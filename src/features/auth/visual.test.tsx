import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ForgotPasswordPage, LoginPage, SignupPage } from './pages';
import { authStrings as s } from './strings';

afterEach(cleanup);

const wrap = (el: JSX.Element, url = '/signup?as=parent') =>
  render(<MemoryRouter initialEntries={[url]}>{el}</MemoryRouter>);

function everyInputHasVisibleLabel(root: HTMLElement) {
  const inputs = root.querySelectorAll('input:not([type=hidden])');
  expect(inputs.length).toBeGreaterThan(0);
  for (const i of inputs) {
    const label = i.id ? root.querySelector(`label[for="${i.id}"]`) : i.closest('label');
    expect(label, `input ${i.id || i.getAttribute('type')} needs a visible label`).not.toBeNull();
    expect(label?.textContent?.trim()).not.toBe('');
  }
}

describe('login page visual pass', () => {
  it('one box for username or email, labelled, with a Forgot password link', () => {
    const { container } = wrap(<LoginPage />);
    everyInputHasVisibleLabel(container);
    expect(screen.queryByRole('tab')).toBeNull();
    expect(screen.getByLabelText(s.loginId)).toBeTruthy();
    expect(screen.getByRole('link', { name: s.forgot }).getAttribute('href')).toBe('/forgot-password');
  });

  it('puts "New here?" above the password help, as a button-shaped link', () => {
    wrap(<LoginPage />, '/login');
    const signup = screen.getByRole('link', { name: s.noAccount });
    const forgot = screen.getByRole('link', { name: s.forgot });
    expect(signup.getAttribute('href')).toBe('/signup');
    expect(signup.className).toContain('rounded-full');
    expect(signup.compareDocumentPosition(forgot) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('says who uses which, and that a parent resets a student password', () => {
    wrap(<LoginPage />);
    expect(screen.getByText(s.loginIntro)).toBeTruthy();
    expect(screen.getByText(s.studentForgot)).toBeTruthy();
  });

  it('has one primary button and it is a 44 px kit button', () => {
    wrap(<LoginPage />);
    const submit = screen.getByRole('button', { name: s.submit });
    expect(submit.className).toContain('min-h-11');
    expect(submit.className).toContain('bg-brand');
  });

  it('the show-password eye is a 44 px target', () => {
    wrap(<LoginPage />);
    expect(screen.getByRole('button', { name: s.show }).className).toContain('min-h-11');
  });

});

describe('other auth screens', () => {
  it('forgot-password has a labelled field, a purpose line and a kit button', () => {
    const { container } = wrap(<ForgotPasswordPage />);
    everyInputHasVisibleLabel(container);
    expect(screen.getByText(s.forgotIntro)).toBeTruthy();
    expect(screen.getByRole('button', { name: s.forgotSend }).className).toContain('min-h-11');
  });

  it('sign-up has labelled fields, including the checkbox, and one primary button', () => {
    const { container } = wrap(<SignupPage />);
    everyInputHasVisibleLabel(container);
    expect(container.querySelectorAll('button.bg-brand')).toHaveLength(1);
  });
});

describe('T-164 restyle', () => {
  it('login shows a decorative art panel, sized and lazy', () => {
    const { container } = wrap(<LoginPage />);
    const img = container.querySelector('img');
    expect(img?.getAttribute('alt')).toBe('');
    expect(img?.getAttribute('width')).not.toBeNull();
    expect(img?.getAttribute('loading')).toBe('lazy');
  });

  it('sign-up shows what we collect and what we never do', () => {
    wrap(<SignupPage />);
    expect(screen.getByRole('heading', { name: s.collectTitle })).toBeTruthy();
    expect(screen.getByRole('heading', { name: s.neverTitle })).toBeTruthy();
    expect(screen.getAllByTestId('promise-item')).toHaveLength(s.collect.length + s.never.length);
    // Kashvi 2026-12-17: no photo/chat/leaderboard line (none of those are public to promise about).
    expect(s.never.join(' ')).not.toMatch(/photo|chat|leaderboard/i);
  });

  it('sign-up keeps its h1 and the login link', () => {
    wrap(<SignupPage />);
    expect(screen.getByRole('heading', { level: 1, name: s.signupTitle })).toBeTruthy();
    expect(screen.getByRole('link', { name: s.loginTitle })).toBeTruthy();
  });
});
