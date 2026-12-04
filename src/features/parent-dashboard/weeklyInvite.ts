import type { SupabaseClient } from '@supabase/supabase-js';

/** on = true starts the weekly invite mail again; false stops it. Role mail still goes out. */
export async function setWeeklyInvite(db: Pick<SupabaseClient, 'rpc'>, on: boolean): Promise<boolean> {
  const { error } = await db.rpc(on ? 'resubscribe_weekly_invite' : 'unsubscribe_weekly_invite');
  return !error;
}
