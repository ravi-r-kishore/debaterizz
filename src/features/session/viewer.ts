// T-026e: who is signed in, for the app shell. The role comes from the profile row only,
// never from user_metadata (which a user can edit). No personal data goes in a URL.
import { useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { safeNext } from '../admin-access/mfa';
import type { ShellRole } from '../shell/nav';

export interface Viewer {
  role: ShellRole;
  name: string | null;
  /** Signed in (for example with Google) but no profile row yet: they still have to register. */
  pendingEmail?: string;
}

const ROLES: ShellRole[] = ['student', 'parent', 'mentor', 'council', 'operator'];

export const toShellRole = (role: string | null | undefined): ShellRole =>
  ROLES.find((r) => r === role) ?? 'visitor';

export function landingFor(role: ShellRole): string {
  return role === 'operator' ? '/operator' : role === 'council' ? '/council' : '/me';
}

/** `next` wins when it is a path on this site; otherwise go by role. */
export function postLoginPath(role: ShellRole, next: string | null | undefined): string {
  const path = safeNext(next);
  return path === '/' ? landingFor(role) : path;
}

export async function loadViewer(db: SupabaseClient): Promise<Viewer> {
  const { data: s } = await db.auth.getSession();
  const user = s.session?.user;
  if (!user) return { role: 'visitor', name: null };
  const { data, error } = await db
    .from('profiles')
    .select('role, display_name')
    .eq('id', user.id)
    .maybeSingle();
  if (!data && !error && user.email) return { role: 'visitor', name: null, pendingEmail: user.email };
  const p = data as { role?: string; display_name?: string } | null;
  return { role: toShellRole(p?.role), name: p?.display_name ?? user.email ?? null };
}

const VISITOR: Viewer = { role: 'visitor', name: null };

/** Follows sign-in and sign-out for the life of the app. */
export function useViewer(db: () => SupabaseClient): Viewer & { ready: boolean } {  const [state, setState] = useState<{ viewer: Viewer; ready: boolean }>({ viewer: VISITOR, ready: false });
  const setViewer = (viewer: Viewer) => setState({ viewer, ready: true });
  useEffect(() => {
    let live = true;
    const client = db();
    const refresh = () =>
      void loadViewer(client)
        .then((v) => live && setViewer(v))
        .catch(() => live && setViewer(VISITOR));
    refresh();
    const { data } = client.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') setViewer(VISITOR);
      else if (event !== 'INITIAL_SESSION') setTimeout(refresh, 0); // not inside the auth callback
    });
    return () => {
      live = false;
      data.subscription.unsubscribe();
    };
  }, [db]);
  return { ...state.viewer, ready: state.ready };
}
