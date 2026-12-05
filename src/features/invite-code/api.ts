// Data side of invite codes.
import type { SupabaseClient } from '@supabase/supabase-js';

export type RedeemResult = 'ok' | 'invalid' | 'locked' | 'error';

/** The server checks the code, expiry and the 5-tries-per-15-minutes lock. */
export async function redeemInvite(supabase: SupabaseClient, code: string): Promise<RedeemResult> {
  const { data, error } = await supabase.rpc('redeem_invite', { p_code: code });
  if (error) return 'error';
  return data === 'ok' || data === 'invalid' || data === 'locked' ? data : 'error';
}
