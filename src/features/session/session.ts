// T-028: session hardening on the browser side. The 1-hour access token and refresh-token
// rotation are set in supabase/config.toml (and must be mirrored in the live project, H-4).
import type { SupabaseClient } from '@supabase/supabase-js';

/** Adult admin roles are signed out after 60 minutes without activity. */
export const IDLE_LIMIT_MS = 60 * 60 * 1000;

export function idleLimitFor(role: string | null | undefined): number | null {
  return role === 'council' || role === 'operator' ? IDLE_LIMIT_MS : null;
}

export interface IdleWatcher {
  touch(): void;
  stop(): void;
}

/** Calls onIdle once if touch() is not called within limitMs. */
export function createIdleWatcher(limitMs: number, onIdle: () => void): IdleWatcher {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const start = () => {
    if (timer !== undefined) clearTimeout(timer);
    timer = setTimeout(onIdle, limitMs);
  };
  start();
  return {
    touch: start,
    stop: () => {
      if (timer !== undefined) clearTimeout(timer);
      timer = undefined;
    },
  };
}

/** Global scope revokes every refresh token for this user, on all devices. */
export async function logOutEverywhere(supabase: Pick<SupabaseClient, 'auth'>): Promise<void> {
  const { error } = await supabase.auth.signOut({ scope: 'global' });
  if (error) throw error;
}
