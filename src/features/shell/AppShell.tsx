import { Suspense, useEffect, useRef, useState } from 'react';
import { ErrorBoundary } from './ErrorBoundary';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { adminLink, menuItems, tabItems, topBarItems, type ShellRole } from './nav';
import { Button } from '../../components/ui';
import { shellStrings as s } from './strings';
import { applyTheme, initialTheme, type Theme } from './theme';
import { ToastProvider } from './Toast';
import { Logo } from '../../components/brand/Logo';
import { PrivacyNotice } from '../privacy-notice/PrivacyNotice';

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `inline-flex min-h-11 items-center whitespace-nowrap rounded-input px-3 font-semibold ${
    isActive ? 'bg-surface-2 text-brand' : 'text-text'
  }`;

export interface ShellAccount {
  name: string | null;
  onLogOut: () => void;
}

export function AppShell({
  viewer = 'visitor',
  account,
}: {
  viewer?: ShellRole;
  account?: ShellAccount;
}) {
  const [theme, setTheme] = useState<Theme>(initialTheme);
  const [openAt, setOpenAt] = useState<string | null>(null);
  const { pathname } = useLocation();

  useEffect(() => applyTheme(theme), [theme]);

  // The menu closes by itself when the page changes.
  const menuOpen = openAt === pathname;
  // Escape closes the slide-out menu and puts focus back on its button.
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpenAt(null);
      menuButton.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [menuOpen]);
  const items = menuItems(viewer);
  const topItems = topBarItems(viewer);
  const admin = adminLink(viewer);
  const menuButton = useRef<HTMLButtonElement>(null);
  const tabs = tabItems(viewer);
  const toggle = () => setTheme(theme === 'dark' ? 'light' : 'dark');

  return (
    <ToastProvider>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded-input focus:bg-surface focus:p-3"
      >
        {s.skipToContent}
      </a>
      <header className="sticky top-0 z-40 border-b border-border bg-surface">
        <div className="mx-auto flex max-w-page items-center justify-between gap-2 px-4 py-2">
          <Link to="/" className="inline-flex min-h-11 items-center text-lg font-bold text-brand">
            <Logo />
          </Link>
          <nav aria-label={s.mainNav} className="hidden items-center gap-1 lg:flex">
            {topItems.map((i) => (
              <NavLink key={i.to} to={i.to} end={i.to === '/'} className={linkClass}>
                {i.label}
              </NavLink>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            {/* On phones the header has no room for this; the same button is in the slide-out menu. */}
            <div className="hidden sm:block">
              <Button variant="secondary" onClick={toggle} className="px-4">
                {theme === 'dark' ? s.themeToLight : s.themeToDark}
              </Button>
            </div>
            {viewer === 'visitor' ? (
              <Link
                to="/login"
                className="inline-flex min-h-11 items-center rounded-full bg-brand px-4 font-semibold text-on-brand"
              >
                {s.logIn}
              </Link>
            ) : (
              <div aria-label={s.accountLabel} role="group" className="flex items-center gap-2">
                {account?.name ? (
                  <span className="hidden font-semibold sm:inline">{account.name}</span>
                ) : null}
                <span className="rounded-full bg-surface-2 px-2 py-1 text-sm">
                  {s.roles[viewer]}
                </span>
                {admin ? (
                  <NavLink to={admin.to} className={`${linkClass} hidden lg:inline-flex`}>
                    {admin.label}
                  </NavLink>
                ) : null}
                <Button variant="secondary" onClick={account?.onLogOut} className="px-4">
                  {s.logOut}
                </Button>
              </div>
            )}
            <Button
              ref={menuButton}
              variant="secondary"
              aria-expanded={menuOpen}
              aria-controls="slide-menu"
              onClick={() => setOpenAt(menuOpen ? null : pathname)}
              className="px-4 lg:hidden"
            >
              {menuOpen ? s.closeMenu : s.openMenu}
            </Button>
          </div>
        </div>
        {menuOpen ? (
          <nav
            id="slide-menu"
            aria-label={s.mainNav}
            className="flex flex-col gap-1 border-t border-border bg-surface p-4 lg:hidden"
          >
            {items.map((i) => (
              <NavLink key={i.to} to={i.to} end={i.to === '/'} className={linkClass}>
                {i.label}
              </NavLink>
            ))}
            <div className="sm:hidden">
              <Button variant="secondary" onClick={toggle} className="w-full">
                {theme === 'dark' ? s.themeToLight : s.themeToDark}
              </Button>
            </div>
          </nav>
        ) : null}
      </header>
      <main
        id="main"
        tabIndex={-1}
        className="mx-auto min-h-[60vh] max-w-page px-4 py-6 pb-24 lg:pb-6"
      >
        <ErrorBoundary>
          <Suspense fallback={<p role="status">{s.loadingPage}</p>}>
            <div key={pathname} className="enter">
              <Outlet />
            </div>
          </Suspense>
        </ErrorBoundary>
      </main>
      <footer
        aria-label={s.footerLabel}
        className="border-t border-border bg-surface px-4 py-6 pb-24 text-muted lg:pb-6"
      >
        <div className="mx-auto max-w-page space-y-2">
          <p>{s.footerNote}</p>
          <ul className="flex flex-wrap gap-x-4 gap-y-1">
            {[...s.footerLinks, s.reportProblem].map((l) => (
              <li key={l.label}>
                <Link to={l.to} className="inline-flex min-h-11 items-center underline">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
          <p className="text-sm">{s.lastUpdated}</p>
        </div>
      </footer>
      {tabs.length > 0 ? (
        <nav
          aria-label={s.tabBar}
          className="fixed inset-x-0 bottom-0 z-40 flex justify-around border-t border-border bg-surface lg:hidden"
        >
          {tabs.map((i) => (
            <NavLink key={i.to} to={i.to} end={i.to === '/'} className={linkClass}>
              {i.label}
            </NavLink>
          ))}
        </nav>
      ) : null}
      <PrivacyNotice />
    </ToastProvider>
  );
}
