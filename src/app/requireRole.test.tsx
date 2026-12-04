// T-175: signed in but the wrong role. A friendly message, no data request.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppRoutes } from './App';
import type { ShellRole } from '../features/shell/nav';
import { roleStrings } from './roleStrings';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function at(path: string, viewer: ShellRole) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes viewer={viewer} ready />
    </MemoryRouter>,
  );
}

const cases: [string, ShellRole, string][] = [
  ['/parent', 'operator', roleStrings.parent],
  ['/parent', 'student', roleStrings.parent],
  ['/parent', 'council', roleStrings.parent],
  ['/queue', 'student', roleStrings.council],
  ['/queue', 'parent', roleStrings.council],
  ['/insights', 'mentor', roleStrings.council],
  ['/council', 'student', roleStrings.council],
  ['/council/schedule', 'parent', roleStrings.council],
  ['/operator', 'student', roleStrings.operator],
  ['/operator/accounts', 'council', roleStrings.operator],
  ['/operator/seats', 'mentor', roleStrings.operator],
];

describe('RequireRole', () => {
  it.each(cases)('%s as %s shows the role message and makes no request', async (path, viewer, msg) => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    at(path, viewer);
    expect(await screen.findByRole('heading', { level: 1, name: msg })).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('points to a home page for the role', async () => {
    at('/parent', 'operator');
    const link = (await screen.findByRole('link', { name: roleStrings.goHome })) as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('/operator');
  });

  it('lets the right roles through', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 401 })));
    at('/parent', 'parent');
    await screen.findByRole('main');
    expect(screen.queryByRole('heading', { level: 1, name: roleStrings.parent })).toBeNull();
  });
});
