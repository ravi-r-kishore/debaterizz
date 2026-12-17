import { Suspense, useEffect, useRef, useState } from 'react';
import { ErrorBoundary } from './ErrorBoundary';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { adminLink, menuItems, tabItems, topBarItems, type ShellRole } from './nav';
import { Button, RolePill } from '../../components/ui';
import { shellStrings as s } from './strings';
import { ToastProvider } from './Toast';
import { Logo } from '../../components/brand/Logo';
import { PrivacyNotice } from '../privacy-notice/PrivacyNotice';

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `inline-flex min-h-11 items-center whitespace-nowrap rounded-input px-3 font-semibold ${
    isActive ? 'bg-surface-2 text-brand' : 'text-text'
  }`;

export interface ShellAccount {
  name: string | null;
  /** Signed in but not registered yet (T-176). */
  pendingEmail?: string;
  onLogOut: () => void;
}

export function AppShell({
  viewer = 'visitor',
  account,
}: {
  viewer?: ShellRole;
  account?: ShellAccount;
}) {
  const [openAt, setOpenAt] = useState<string | null>(null);
  const { pathname } = useLocation();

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
  // T-174: when the display name is the role word, show it once (kept on phones too).
  const sameAsRole =
    viewer !== 'visitor' &&
    !!account?.name &&
    account.name.trim().toLowerCase() === s.roles[viewer].toLowerCase();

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
            {viewer === 'visitor' && account?.pendingEmail ? (
              <div aria-label={s.accountLabel} role="group" className="flex items-center gap-2">
                <span className="hidden max-w-48 truncate font-semibold sm:inline">
                  {account.pendingEmail}
                </span>
                {/* Not on the sign-up page itself: the form there is the way to finish. */}
                {pathname === '/signup' ? null : (
                <Link
                  to="/signup?as=parent"
                  className="inline-flex min-h-11 items-center whitespace-nowrap rounded-full bg-brand px-3 text-sm font-semibold text-on-brand sm:px-4 sm:text-base"
                >
                  {s.finishSignup}
                </Link>
                )}
                <Button
                  variant="secondary"
                  onClick={account.onLogOut}
                  className="hidden px-4 sm:inline-flex"
                >
                  {s.logOut}
                </Button>
              </div>
            ) : viewer === 'visitor' ? (
              <div className="flex items-center gap-2">
                <Link
                  to="/login"
                  className="inline-flex min-h-11 items-center whitespace-nowrap rounded-full border border-border px-3 text-sm font-semibold hover:bg-surface-raised sm:px-4 sm:text-base"
                >
                  {s.logIn}
                </Link>
                <Link
                  to="/signup"
                  className="hidden min-h-11 items-center whitespace-nowrap rounded-full bg-brand px-4 font-semibold text-on-brand sm:inline-flex"
                >
                  {s.join}
                </Link>
              </div>
            ) : (
              <div aria-label={s.accountLabel} role="group" className="flex items-center gap-2">
                {sameAsRole ? (
                  <span className="font-semibold">{account?.name}</span>
                ) : (
                  <>
                    {account?.name ? (
                      <span className="hidden max-w-40 truncate font-semibold xl:inline">
                        {account.name}
                      </span>
                    ) : null}
                    <RolePill className="hidden sm:inline-flex">{s.roles[viewer]}</RolePill>
                  </>
                )}
                {admin ? (
                  <NavLink to={admin.to} className={`${linkClass} hidden lg:inline-flex`}>
                    {admin.label}
                  </NavLink>
                ) : null}
                <Button
                  variant="secondary"
                  onClick={account?.onLogOut}
                  className="hidden px-4 sm:inline-flex"
                >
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
              className="whitespace-nowrap px-3 text-sm sm:text-base lg:hidden"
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
            {account && (viewer !== 'visitor' || account.pendingEmail) ? (
              // Phones: the role badge and Log out live here so Open menu is never pushed off screen.
              <div className="mt-2 flex items-center justify-between gap-2 border-t border-border pt-3 sm:hidden">
                <span className="min-w-0 truncate text-sm text-muted">
                  {viewer === 'visitor'
                    ? account.pendingEmail
                    : [sameAsRole ? null : account.name, s.roles[viewer]].filter(Boolean).join(' · ')}
                </span>
                <Button variant="secondary" onClick={account.onLogOut} className="shrink-0 px-4">
                  {s.logOut}
                </Button>
              </div>
            ) : null}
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
