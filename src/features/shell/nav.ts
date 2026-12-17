// Which links each role sees in the top bar, slide-out menu and phone tab bar. Showing a link is not
// permission: the routes and the database check again.
import { shellStrings as s } from './strings';

export type ShellRole = 'visitor' | 'student' | 'parent' | 'mentor' | 'council' | 'operator';

export interface NavItem {
  to: string;
  label: string;
}

/** Links for the top bar and slide-out menu. Debates and Topics need an account, so visitors do not see them. */
export function menuItems(role: ShellRole): NavItem[] {
  const items: NavItem[] = [{ to: '/', label: s.nav.home }];
  // Visitors get more than one tab (Kashvi, 2026-12-17): the public pages that explain the portal.
  if (role === 'visitor') {
    items.push(
      { to: '/about', label: s.nav.about },
      { to: '/how-it-works', label: s.nav.howItWorks },
      { to: '/badges-and-xp', label: s.nav.badgesXp },
    );
  }
  if (role !== 'visitor') {
    items.push({ to: '/debates', label: s.nav.debates }, { to: '/topics', label: s.nav.topics });
    items.push({ to: '/dossiers', label: s.nav.dossiers });
    items.push({ to: '/me', label: s.nav.me });
  }
  if (role === 'parent') items.push({ to: '/parent', label: s.nav.children });
  if (role === 'operator') items.push({ to: '/operator', label: s.nav.operator });
  if (role === 'council') items.push({ to: '/council', label: s.nav.council });
  if (role === 'council' || role === 'operator') items.push({ to: '/queue', label: s.nav.queue });
  return items;
}

/** The Council or Operator area link. It sits in the account area so the top bar keeps 5 links. */
export function adminLink(role: ShellRole): NavItem | null {
  if (role === 'operator') return { to: '/operator', label: s.nav.operator };
  if (role === 'council') return { to: '/council', label: s.nav.council };
  return null;
}

/** Top bar links on wide screens: at most 5 (PRD 12.5). The slide-out menu keeps every link. */
export function topBarItems(role: ShellRole): NavItem[] {
  const admin = adminLink(role);
  const items = menuItems(role).filter((i) => i.to !== admin?.to);
  // Over the limit: Dossiers stays in the slide-out menu only.
  return items.length > 5 ? items.filter((i) => i.to !== '/dossiers') : items;
}

/** Bottom tab bar for logged-in phones only: Home, Debates, Topics, Me; Queue for council. */
export function tabItems(role: ShellRole): NavItem[] {
  // Dossiers stays out of the phone tab bar so its layout does not change; it is in the menu.
  return role === 'visitor' ? [] : menuItems(role).filter((i) => i.to !== '/dossiers');
}
