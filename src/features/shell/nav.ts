import { shellStrings as s } from './strings';

export type ShellRole = 'visitor' | 'student' | 'parent' | 'mentor' | 'council' | 'operator';

export interface NavItem {
  to: string;
  label: string;
}

const base: NavItem[] = [
  { to: '/', label: s.nav.home },
  { to: '/debates', label: s.nav.debates },
  { to: '/topics', label: s.nav.topics },
];

/** Links for the top bar and slide-out menu. */
export function menuItems(role: ShellRole): NavItem[] {
  const items = [...base];
  if (role !== 'visitor') items.push({ to: '/me', label: s.nav.me });
  if (role === 'operator') items.push({ to: '/operator', label: s.nav.operator });
  if (role === 'council') items.push({ to: '/council', label: s.nav.council });
  if (role === 'council' || role === 'operator') items.push({ to: '/queue', label: s.nav.queue });
  return items;
}

/** Bottom tab bar for logged-in phones only: Home, Debates, Topics, Me; Queue for council. */
export function tabItems(role: ShellRole): NavItem[] {
  return role === 'visitor' ? [] : menuItems(role);
}
