// Route guard for every signed-in page. Waits until the session is known, then shows visitors a
// "Log in to see this" prompt with ?next= so they come back after logging in.
import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import type { ShellRole } from '../features/shell/nav';
import { signInStrings as s } from './signInStrings';

/**
 * Layout route for pages that need an account. While the viewer is unknown it shows nothing but a
 * loading line, so a signed-in user is never bounced. A visitor gets a friendly prompt and the page
 * (and its data requests) never starts. The server still refuses every request on its own.
 */
export function RequireSignIn({
  viewer,
  ready,
  pending = false,
}: {
  viewer: ShellRole;
  ready: boolean;
  /** Signed in with Google but not registered yet: finish sign-up first. */
  pending?: boolean;
}) {
  const { pathname, search } = useLocation();
  if (!ready) return <p role="status">{s.loading}</p>;
  if (viewer !== 'visitor') return <Outlet />;
  if (pending) return <Navigate to="/signup?as=parent" replace />;
  return (
    <section className="mx-auto max-w-xl space-y-3 rounded-panel border border-border bg-surface p-6 text-center">
      <h1>{s.title}</h1>
      <p className="text-muted">{s.body}</p>
      <Link
        to={`/login?next=${encodeURIComponent(pathname + search)}`}
        className="inline-flex min-h-11 items-center rounded-full bg-brand px-6 font-semibold text-on-brand"
      >
        {s.logIn}
      </Link>
    </section>
  );
}
