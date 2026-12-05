// Data side of serious concerns and the contact sheet. Operator and Deputy only.
import type { SupabaseClient } from '@supabase/supabase-js';

export interface Escalation {
  source: string;
  id: string;
  level: number | null;
  age_hours: number;
  status: string;
}
export interface Incident {
  id: number;
  level: number;
  source: string;
  ref: string | null;
  status: string;
  content_copy: string;
  opened_at: string;
  closed_at: string | null;
  outcome: string | null;
  review_note: string | null;
  timeline: { at: string; kind: string; note: string | null; by: string | null }[];
}
export interface Contact {
  kind: string;
  label: string;
  value: string;
  updated_at: string;
}

/** All of these are server functions that check the admin seat and the authenticator level. */
export async function listEscalations(c: SupabaseClient): Promise<Escalation[]> {
  const { data, error } = await c.rpc('escalations_list');
  return !error && Array.isArray(data) ? (data as Escalation[]) : [];
}
export async function getIncident(c: SupabaseClient, id: number): Promise<Incident | null> {
  const { data, error } = await c.rpc('incident_get', { p_id: id });
  return error || !data ? null : (data as Incident);
}
export async function listContacts(c: SupabaseClient): Promise<Contact[]> {
  const { data, error } = await c.rpc('contact_sheet');
  return !error && Array.isArray(data) ? (data as Contact[]) : [];
}
export async function isMaintenanceOn(c: SupabaseClient): Promise<boolean> {
  const { data, error } = await c.rpc('maintenance_on');
  return !error && data === true;
}

async function call(c: SupabaseClient, fn: string, args: Record<string, unknown>): Promise<boolean> {
  const { error } = await c.rpc(fn, args);
  return !error;
}
export const addEntry = (c: SupabaseClient, id: number, kind: string, note: string) =>
  call(c, 'incident_add_event', { p_id: id, p_kind: kind, p_note: note });
export const setLevel = (c: SupabaseClient, id: number, level: number) =>
  call(c, 'incident_set_level', { p_id: id, p_level: level });
export const closeIncident = (c: SupabaseClient, id: number, outcome: string, review: string) =>
  call(c, 'incident_close', { p_id: id, p_outcome: outcome, p_review_note: review });
export const setContact = (c: SupabaseClient, kind: string, label: string, value: string) =>
  call(c, 'contact_sheet_set', { p_kind: kind, p_label: label, p_value: value });
export const maintenanceSet = (c: SupabaseClient, on: boolean, reason: string) =>
  call(c, 'maintenance_set', { p_on: on, p_reason: reason });
