// Data side of the hidden items and takedown screen. A takedown needs a second adult to confirm.
import type { SupabaseClient } from '@supabase/supabase-js';

export interface HiddenItem {
  id: number;
  action: string;
  item_type: string;
  item_text: string | null;
  reason: string | null;
  council_name: string | null;
  created_at: string;
  days_waiting: number;
}
export interface Takedown {
  id: number;
  item_type: string;
  item_id: string;
  reason: string;
  requested_at: string;
  mine: boolean;
}
export interface OldReport {
  id: string;
  item_type: string;
  category: string;
  must_escalate: boolean;
  status: string;
  age_hours: number;
}

async function rows<T>(c: SupabaseClient, fn: string): Promise<T[]> {
  const { data, error } = await c.rpc(fn);
  return !error && Array.isArray(data) ? (data as T[]) : [];
}
async function call(c: SupabaseClient, fn: string, args: Record<string, unknown>): Promise<boolean> {
  const { error } = await c.rpc(fn, args);
  return !error;
}

/** Each is a server function that checks the admin seat and the authenticator level. */
export const listHidden = (c: SupabaseClient) => rows<HiddenItem>(c, 'hidden_by_council');
export const listTakedowns = (c: SupabaseClient) => rows<Takedown>(c, 'takedown_pending');
export const listOver48 = (c: SupabaseClient) => rows<OldReport>(c, 'reports_over_48h');
export const hiddenReview = (c: SupabaseClient, id: number, decision: 'confirm' | 'restore' | 'escalate') =>
  call(c, 'hidden_review', { p_action: id, p_decision: decision });
export const confirmTakedown = (c: SupabaseClient, id: number) => call(c, 'takedown_confirm', { p_id: id });
export const cancelTakedown = (c: SupabaseClient, id: number) => call(c, 'takedown_cancel', { p_id: id });
