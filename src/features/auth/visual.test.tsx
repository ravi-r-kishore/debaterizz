import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ForgotPasswordPage, LoginPage, SignupPage } from './pages';
import { authStrings as s } from './strings';

afterEach(cleanup);

const wrap = (el: JSX.Element) => render(<MemoryRouter>{el}</MemoryRouter>);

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
  for (const tab of ['Parent', 'Mentor or council']) {
    it(`${tab} tab: labelled fields and a Forgot password link`, () => {
      const { container } = wrap(<LoginPage />);
      fireEvent.click(screen.getByRole('tab', { name: tab }));
      everyInputHasVisibleLabel(container);
      const link = screen.getByRole('link', { name: s.forgot });
      expect(link.getAttribute('href')).toBe('/forgot-password');
    });
  }

  it('Student tab: labelled fields and no email reset link (a parent resets it)', () => {
    const { container } = wrap(<LoginPage />);
    everyInputHasVisibleLabel(container);
    expect(screen.queryByRole('link', { name: s.forgot })).toBeNull();
  });

  it('the parent tab has its own help line', () => {
    wrap(<LoginPage />);
    fireEvent.click(screen.getByRole('tab', { name: 'Parent' }));
    expect(screen.getByText(s.parentHelp)).toBeTruthy();
    expect(screen.queryByText(s.adultHelp)).toBeNull();
  });

  it('the student tab says a parent resets the password', () => {
    wrap(<LoginPage />);
    expect(screen.getByText(s.studentForgot)).toBeTruthy();
  });

  it('the other tabs do not show the student note', () => {
    wrap(<LoginPage />);
    fireEvent.click(screen.getByRole('tab', { name: 'Parent' }));
    expect(screen.queryByText(s.studentForgot)).toBeNull();
  });

  it('has one primary button and it is a 44 px kit button', () => {
    wrap(<LoginPage />);
    const submit = screen.getByRole('button', { name: s.submit });
    expect(submit.className).toContain('min-h-11');
    expect(submit.className).toContain('bg-brand');
  });

  it('tabs and the show-password eye are 44 px targets', () => {
    wrap(<LoginPage />);
    for (const t of screen.getAllByRole('tab')) expect(t.className).toContain('min-h-11');
    expect(screen.getByRole('button', { name: s.show }).className).toContain('min-h-11');
  });

  it('says what the adult tab is for', () => {
    wrap(<LoginPage />);
    fireEvent.click(screen.getByRole('tab', { name: 'Mentor or council' }));
    expect(screen.getByText(s.adultHelp)).toBeTruthy();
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
  });

  it('sign-up keeps its h1 and the login link', () => {
    wrap(<SignupPage />);
    expect(screen.getByRole('heading', { level: 1, name: s.signupTitle })).toBeTruthy();
    expect(screen.getByRole('link', { name: s.loginTitle })).toBeTruthy();
  });
});
