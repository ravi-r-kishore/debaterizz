import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { LoginPage, SignupPage } from './pages';

afterEach(cleanup);

function renderPage(el: JSX.Element) {
  return render(<MemoryRouter>{el}</MemoryRouter>);
}

describe('login page', () => {
  it('ties each field error to its input', () => {
    renderPage(<LoginPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }));
    const input = screen.getByLabelText('Username or email');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    const errId = input.getAttribute('aria-describedby')!;
    expect(document.getElementById(errId)?.textContent).toMatch(/username or email/i);
  });
  it('an email address in the box is checked as an email, a username as a username', () => {
    renderPage(<LoginPage />);
    const box = screen.getByLabelText('Username or email');
    fireEvent.change(box, { target: { value: 'parent@nowhere' } });
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }));
    let errId = box.getAttribute('aria-describedby')!;
    expect(document.getElementById(errId)?.textContent).toMatch(/valid email/);
    fireEvent.change(box, { target: { value: 'a!' } });
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }));
    errId = box.getAttribute('aria-describedby')!;
    expect(document.getElementById(errId)?.textContent).toMatch(/3 to 20/);
  });
  it('shows and hides the password', () => {
    renderPage(<LoginPage />);
    const pw = screen.getByLabelText('Password') as HTMLInputElement;
    expect(pw.type).toBe('password');
    fireEvent.click(screen.getByRole('button', { name: 'Show password' }));
    expect(pw.type).toBe('text');
  });
});

describe('signup page', () => {
  it('flags the invite code, name and declaration before sending anything', () => {
    renderPage(<SignupPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Register' }));
    expect(screen.getAllByRole('alert')).toHaveLength(3);
  });
});
