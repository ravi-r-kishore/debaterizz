// Data side of the Operator's account tools. Every lookup is logged with its reason.
import type { SupabaseClient } from '@supabase/supabase-js';

export interface AccountHit {
  id: string;
  display_name: string;
  role: string;
  status: string;
  grade: number | null;
}
export interface AccountPageData {
  id: string;
  display_name: string;
  role: string;
  status: string;
  grade: number | null;
  school_text: string | null;
  photo: string;
  last_active_at: string | null;
  lock: { reason: string; until: string | null; at: string } | null;
  removal: { removed_at: string; delete_after: string } | null;
  consents: { version: number | string; given_at: string; revoked_at: string | null }[];
  events: { kind: string; at: string; reason: string | null }[];
}
export interface PendingAction {
  id: number;
  kind: string;
  subject: string;
  subject_name: string | null;
  reason: string;
  requested_at: string;
  mine: boolean;
}
export interface RequestArgs {
  kind: 'remove_account' | 'delete_account';
  subject: string;
  reason: string;
  basis: 'parent_request' | 'legal_requirement' | null;
}

/** Each of these is a server function that checks the admin seat and authenticator level, and logs the reason. */
export async function accountSearch(c: SupabaseClient, query: string, reason: string): Promise<AccountHit[] | null> {
  const { data, error } = await c.rpc('account_search', { p_query: query, p_reason: reason });
  return error || !Array.isArray(data) ? null : (data as AccountHit[]);
}
export async function accountPage(c: SupabaseClient, id: string, reason: string): Promise<AccountPageData | null> {
  const { data, error } = await c.rpc('account_page', { p_subject: id, p_reason: reason });
  return error || !data ? null : (data as AccountPageData);
}
export async function listPendingActions(c: SupabaseClient): Promise<PendingAction[]> {
  const { data, error } = await c.rpc('staff_pending');
  return !error && Array.isArray(data) ? (data as PendingAction[]) : [];
}

async function call(c: SupabaseClient, fn: string, args: Record<string, unknown>): Promise<boolean> {
  const { error } = await c.rpc(fn, args);
  return !error;
}
export const lockAccount = (c: SupabaseClient, id: string, reason: string, until: string | null) =>
  call(c, 'account_lock', { p_subject: id, p_reason: reason, p_until: until });
export const unlockAccount = (c: SupabaseClient, id: string, reason: string) =>
  call(c, 'account_unlock', { p_subject: id, p_reason: reason });
export const requestAction = (c: SupabaseClient, a: RequestArgs) =>
  call(c, 'staff_request', { p_kind: a.kind, p_subject: a.subject, p_reason: a.reason, p_basis: a.basis, p_checks: null });
export const confirmAction = (c: SupabaseClient, id: number) => call(c, 'staff_confirm', { p_id: id });
export const cancelAction = (c: SupabaseClient, id: number) => call(c, 'staff_cancel', { p_id: id });
export const addAppealNote = (c: SupabaseClient, id: string, note: string) =>
  call(c, 'add_appeal_note', { p_subject: id, p_note: note });
