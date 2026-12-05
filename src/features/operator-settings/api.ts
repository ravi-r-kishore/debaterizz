// Data side of operator settings. Each change needs a reason and is logged.
import type { SupabaseClient } from '@supabase/supabase-js';

export interface SettingRow {
  key: string;
  label: string;
  value: number;
  default_val: number;
  min_val: number;
  max_val: number;
  owner: string;
  changed_by_name: string | null;
  changed_at: string | null;
}
export interface FilterRow {
  kind: 'word' | 'domain';
  value: string;
  added_at: string;
}

async function rows<T>(c: SupabaseClient, fn: string): Promise<T[]> {
  const { data, error } = await c.rpc(fn);
  return !error && Array.isArray(data) ? (data as T[]) : [];
}

/** Each is a server function that checks the admin seat and the authenticator level, and the limits. */
export const listSettings = (c: SupabaseClient) => rows<SettingRow>(c, 'operator_settings_list');
export const listFilters = (c: SupabaseClient) => rows<FilterRow>(c, 'operator_filter_list');
export async function saveSetting(c: SupabaseClient, key: string, value: number, reason: string): Promise<boolean> {
  const { error } = await c.rpc('operator_set_setting', { p_key: key, p_value: value, p_reason: reason });
  return !error;
}
export async function removeFilter(c: SupabaseClient, kind: string, value: string, reason: string): Promise<boolean> {
  const { error } = await c.rpc('operator_filter_remove', { p_kind: kind, p_value: value, p_reason: reason });
  return !error;
}
