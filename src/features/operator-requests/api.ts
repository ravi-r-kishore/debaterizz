// Data side of data requests.
import type { SupabaseClient } from '@supabase/supabase-js';

export interface RequestRow {
  id: number;
  kind: string;
  due_at: string;
  days_left: number;
  overdue: boolean;
  identity_check: string;
  status: string;
  note: string | null;
}

/** All of these are server functions that check the admin seat and the authenticator level themselves. */
export async function listRequests(c: SupabaseClient): Promise<RequestRow[]> {
  const { data, error } = await c.rpc('request_list');
  return !error && Array.isArray(data) ? (data as RequestRow[]) : [];
}

async function call(c: SupabaseClient, fn: string, args: Record<string, unknown>): Promise<boolean> {
  const { error } = await c.rpc(fn, args);
  return !error;
}

export function openRequest(
  c: SupabaseClient,
  a: { kind: string; parent: string; child: string | null; identity: string; note: string },
) {
  return call(c, 'request_open', {
    p_kind: a.kind,
    p_parent: a.parent,
    p_child: a.child,
    p_identity: a.identity,
    p_note: a.note,
  });
}
export const acknowledge = (c: SupabaseClient, id: number) => call(c, 'request_acknowledge', { p_id: id });
export const closeRequest = (c: SupabaseClient, id: number, outcome: 'done' | 'refused', note: string) =>
  call(c, 'request_close', { p_id: id, p_outcome: outcome, p_note: note });
export const withdrawConsent = (c: SupabaseClient, id: number) => call(c, 'request_withdraw_consent', { p_id: id });
export const startErasure = (c: SupabaseClient, id: number) => call(c, 'request_erase_start', { p_id: id });
export const correctSchool = (c: SupabaseClient, id: number, school: string, reason: string) =>
  call(c, 'request_correct_school', { p_id: id, p_school: school, p_reason: reason });

/** The server writes the lookup to the access log, then returns the child's data as JSON. */
export async function accessExport(c: SupabaseClient, id: number): Promise<unknown | null> {
  const { data, error } = await c.rpc('request_access_export', { p_id: id });
  return error ? null : data;
}
