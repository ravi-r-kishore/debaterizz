// Route guard for role-only areas (parent, council, operator). Friendly only: the database refuses
// every request from the wrong role anyway. See docs/guide/ROLES-AND-PERMISSIONS.md.
import { Link, Outlet } from 'react-router-dom';
import type { ShellRole } from '../features/shell/nav';
import { roleStrings as s } from './roleStrings';

const homeFor = (r: ShellRole) => (r === 'operator' ? '/operator' : r === 'council' ? '/council' : '/me');

/**
 * Layout route for role-only pages. A signed-in person with another role sees a plain message and the
 * page (and its data requests) never starts. Visitors are handled by RequireSignIn, which wraps this.
 * The server still refuses every request on its own.
 */
export function RequireRole({
  viewer,
  allow,
  message,
}: {
  viewer: ShellRole;
  allow: ShellRole[];
  message: string;
}) {
  if (allow.includes(viewer)) return <Outlet />;
  return (
    <section className="mx-auto max-w-xl space-y-3 rounded-panel border border-border bg-surface p-6 text-center">
      <h1>{message}</h1>
      <p className="text-muted">{s.body}</p>
      <Link
        to={homeFor(viewer)}
        className="inline-flex min-h-11 items-center rounded-full bg-brand px-6 font-semibold text-on-brand"
      >
        {s.goHome}
      </Link>
    </section>
  );
}
