import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../../app/App';
import { menuItems, tabItems, topBarItems } from './nav';
import { ToastProvider, useToast } from './Toast';

afterEach(() => {
  cleanup();
  document.documentElement.classList.remove('dark');
  window.localStorage.clear();
});

const renderAt = (
  path: string,
  role?: Parameters<typeof menuItems>[0],
  account?: { name: string | null; onLogOut: () => void },
) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes viewer={role} account={account} />
    </MemoryRouter>,
  );

describe('nav items', () => {
  it('visitors get no tab bar and no Me link', () => {
    expect(tabItems('visitor')).toEqual([]);
    expect(menuItems('visitor').map((i) => i.label)).not.toContain('Me');
  });
  it('Dossiers is in the menu next to Topics for every signed-in role, not for visitors', () => {
    for (const r of ['student', 'parent', 'mentor', 'council', 'operator'] as const) {
      const to = menuItems(r).map((i) => i.to);
      expect(to.indexOf('/dossiers')).toBe(to.indexOf('/topics') + 1);
    }
    expect(menuItems('visitor').map((i) => i.to)).not.toContain('/dossiers');
  });
  it('the top bar keeps at most 5 links and the phone tab bar has no Dossiers', () => {
    for (const r of ['student', 'parent', 'mentor', 'council', 'operator'] as const) {
      expect(topBarItems(r).length).toBeLessThanOrEqual(5);
      expect(tabItems(r).map((i) => i.to)).not.toContain('/dossiers');
    }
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
  it('has no theme switch (dark only)', () => {
    renderAt('/');
    expect(screen.queryByRole('button', { name: /theme/i })).toBeNull();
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
  it('logged-out header shows Log in and no account area', () => {
    renderAt('/nope');
    expect(screen.getAllByText('Log in').length).toBeGreaterThan(0);
    expect(screen.queryByText('Log out')).toBeNull();
  });
  it('signed-in header shows name, role chip and Log out, and no Log in', () => {
    renderAt('/nope', 'council', { name: 'Asha', onLogOut: vi.fn() });
    expect(screen.getByText('Asha')).toBeTruthy();
    const group = screen.getByRole('group', { name: 'Your account' });
    expect(group.textContent).toContain('Council');
    expect(screen.getByText('Log out')).toBeTruthy();
    expect(screen.queryByText('Log in')).toBeNull();
  });
  it.each([
    ['operator', 'Operator', 'Operator tools'],
    ['council', 'Council', 'Council tools'],
  ] as const)(
    'T-174: %s with display name equal to the role word shows it once',
    (role, word, linkLabel) => {
      renderAt('/nope', role, { name: word, onLogOut: vi.fn() });
      const group = screen.getByRole('group', { name: 'Your account' });
      const texts = Array.from(group.querySelectorAll('*'))
        .filter((el) => el.children.length === 0)
        .map((el) => el.textContent?.trim());
      expect(texts.filter((t) => t === word)).toHaveLength(1);
      const link = within(group).getByRole('link', { name: linkLabel });
      expect(link.textContent).toBe(linkLabel);
    },
  );
  it('T-174: a different display name keeps the role chip', () => {
    renderAt('/nope', 'operator', { name: 'Asha', onLogOut: vi.fn() });
    const group = screen.getByRole('group', { name: 'Your account' });
    expect(group.textContent).toContain('Asha');
    expect(group.textContent).toContain('Operator');
  });
  it('UX review: on phones the role chip and Log out move into the menu so Open menu fits', () => {
    const onLogOut = vi.fn();
    renderAt('/nope', 'operator', { name: 'Asha', onLogOut });
    const group = screen.getByRole('group', { name: 'Your account' });
    const headerLogOut = within(group).getByRole('button', { name: 'Log out' });
    expect(headerLogOut.className).toMatch(/(^| )hidden( |$)/);
    expect(headerLogOut.className).toContain('sm:inline-flex');
    const chip = within(group).getByText('Operator');
    expect(chip.className).toContain('hidden');
    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    const menu = document.getElementById('slide-menu')!;
    expect(menu.textContent).toContain('Asha · Operator');
    fireEvent.click(within(menu).getByRole('button', { name: 'Log out' }));
    expect(onLogOut).toHaveBeenCalledTimes(1);
  });
  it('Log out calls the handler', () => {
    const onLogOut = vi.fn();
    renderAt('/nope', 'student', { name: 'Ravi', onLogOut });
    fireEvent.click(screen.getByText('Log out'));
    expect(onLogOut).toHaveBeenCalledTimes(1);
  });
  it('adds the role area link: operator, council, or Me', () => {
    expect(menuItems('operator').map((i) => i.to)).toContain('/operator');
    expect(menuItems('council').map((i) => i.to)).toContain('/council');
    expect(menuItems('council').map((i) => i.to)).not.toContain('/operator');
    expect(menuItems('parent').map((i) => i.to)).toContain('/me');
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
