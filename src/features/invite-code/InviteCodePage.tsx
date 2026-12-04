import { getSupabase } from '../../lib/supabase';
import { redeemInvite } from './api';
import { InviteCode } from './InviteCode';

export function InviteCodePage() {
  return <InviteCode onRedeem={(c) => redeemInvite(getSupabase(), c)} />;
}
