import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppRoutes } from './App';
import { menuItems } from '../features/shell/nav';
import { signInStrings as s } from './signInStrings';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const signedInPaths = [
  '/debates',
  '/debates/d1',
  '/topics',
  '/topics/propose',
  '/topics/t1',
  '/resources',
  '/resources/share',
  '/dossiers',
  '/dossiers/mine',
  '/dossiers/x1',
  '/dossiers/x1/edit',
  '/parent',
  '/insights',
  '/queue',
  '/council',
  '/council/schedule',
  '/operator',
  '/operator/settings',
  '/leaderboard',
  '/me',
  '/me/badges',
  '/me/feedback',
  '/invite',
  '/mentor/apply',
  '/blog',
  '/blog/write',
  '/blog/b1',
];

const publicPaths = ['/', '/about', '/how-it-works', '/contact', '/help', '/terms', '/privacy', '/code-of-conduct', '/login', '/signup', '/forgot-password'];

function at(path: string, viewer: 'visitor' | 'student', ready = true) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes viewer={viewer} ready={ready} />
    </MemoryRouter>,
  );
}

describe('RequireSignIn', () => {
  it.each(signedInPaths)('shows a friendly prompt to a visitor at %s and makes no request', async (path) => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    at(path, 'visitor');
    expect(await screen.findByRole('heading', { level: 1, name: s.title })).toBeTruthy();
    const link = within(screen.getByRole('main')).getByRole('link', { name: s.logIn }) as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe(`/login?next=${encodeURIComponent(path)}`);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('keeps the query string in the return path', async () => {
    at('/topics?tag=school', 'visitor');
    await screen.findByRole('heading', { level: 1, name: s.title });
    const link = within(screen.getByRole('main')).getByRole('link', { name: s.logIn }) as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe(`/login?next=${encodeURIComponent('/topics?tag=school')}`);
  });

  it.each(publicPaths)('leaves %s public', async (path) => {
    at(path, 'visitor');
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('heading', { level: 1, name: s.title })).toBeNull();
  });

  it('waits while the viewer is not known yet: no prompt, no page', () => {
    at('/debates', 'visitor', false);
    expect(screen.queryByRole('heading', { level: 1, name: s.title })).toBeNull();
    expect(within(screen.getByRole('main')).queryByRole('link', { name: s.logIn })).toBeNull();
  });

  it('never bounces a signed-in user', async () => {
    at('/leaderboard', 'student');
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('heading', { level: 1, name: s.title })).toBeNull();
  });
});

describe('visitor navigation', () => {
  it('does not offer Debates or Topics to a visitor', () => {
    const labels = menuItems('visitor').map((i) => i.label);
    expect(labels).not.toContain('Debates');
    expect(labels).not.toContain('Topics');
  });
  it('still offers them once signed in', () => {
    const labels = menuItems('student').map((i) => i.label);
    expect(labels).toContain('Debates');
    expect(labels).toContain('Topics');
  });
});
