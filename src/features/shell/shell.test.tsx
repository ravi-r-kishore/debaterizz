import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { AppRoutes } from '../../app/App';
import { menuItems, tabItems } from './nav';
import { ToastProvider, useToast } from './Toast';

afterEach(() => {
  cleanup();
  document.documentElement.classList.remove('dark');
  window.localStorage.clear();
});

const renderAt = (path: string, role?: Parameters<typeof menuItems>[0]) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes viewer={role} />
    </MemoryRouter>,
  );

describe('nav items', () => {
  it('visitors get no tab bar and no Me link', () => {
    expect(tabItems('visitor')).toEqual([]);
    expect(menuItems('visitor').map((i) => i.label)).not.toContain('Me');
  });
  it('students get Home, Debates, Topics, Me', () => {
    expect(tabItems('student').map((i) => i.label)).toEqual(['Home', 'Debates', 'Topics', 'Me']);
  });
  it('council also gets Queue; students do not', () => {
    expect(tabItems('council').map((i) => i.label)).toContain('Queue');
    expect(tabItems('student').map((i) => i.label)).not.toContain('Queue');
  });
});

describe('app shell', () => {
  it('has a skip link to main content and a main landmark with that id', () => {
    renderAt('/');
    expect(screen.getByText('Skip to main content').getAttribute('href')).toBe('#main');
    expect(screen.getByRole('main').id).toBe('main');
  });
  it('shows the footer and a log in link for visitors', () => {
    renderAt('/');
    expect(screen.getByRole('contentinfo')).toBeTruthy();
    // The header and the home page both offer a Log in link.
    expect(screen.getAllByText('Log in').length).toBeGreaterThan(0);
  });
  it('toggles the dark theme class and remembers it', () => {
    renderAt('/');
    fireEvent.click(screen.getByText('Switch to dark theme'));
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(window.localStorage.getItem('dr-theme')).toBe('dark');
  });
  it('opens and closes the slide-out menu', () => {
    renderAt('/');
    const btn = screen.getByText('Open menu');
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(btn);
    expect(screen.getByText('Close menu').getAttribute('aria-expanded')).toBe('true');
    expect(document.getElementById('slide-menu')).toBeTruthy();
  });
  it('shows the bottom tab bar for logged-in users only', () => {
    renderAt('/', 'student');
    expect(screen.getByRole('navigation', { name: 'Quick links' })).toBeTruthy();
    cleanup();
    renderAt('/');
    expect(screen.queryByRole('navigation', { name: 'Quick links' })).toBeNull();
  });
  it('shows a friendly not-found page', () => {
    renderAt('/nope');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
      'We could not find that page',
    );
  });
});

describe('toast', () => {
  function Trigger() {
    const t = useToast();
    return (
      <button type="button" onClick={() => t.show('Saved')}>
        go
      </button>
    );
  }
  it('shows a message in a polite live region and can be dismissed', () => {
    render(
      <ToastProvider>
        <Trigger />
      </ToastProvider>,
    );
    act(() => fireEvent.click(screen.getByText('go')));
    expect(screen.getByRole('status').textContent).toContain('Saved');
    fireEvent.click(screen.getByText('Dismiss'));
    expect(screen.queryByText('Saved')).toBeNull();
  });
});
