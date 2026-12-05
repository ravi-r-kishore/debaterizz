import type { SupabaseClient } from '@supabase/supabase-js';

/** on = true starts the weekly invite mail again; false stops it. Role mail still goes out. */
export async function setWeeklyInvite(db: Pick<SupabaseClient, 'rpc'>, on: boolean): Promise<boolean> {
  const { error } = await db.rpc(on ? 'resubscribe_weekly_invite' : 'unsubscribe_weekly_invite');
  return !error;
}

/** True when the weekly invite is on, false when stopped, null when it cannot be read (then the card assumes on). */
export async function readWeeklyInvite(db: Pick<SupabaseClient, 'rpc'>): Promise<boolean | null> {
  const { data, error } = await db.rpc('weekly_invite_on');
  return error || typeof data !== 'boolean' ? null : data;
}
