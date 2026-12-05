// Data side of versioned legal documents.
import type { SupabaseClient } from '@supabase/supabase-js';

export type LegalKind = 'privacy' | 'conduct' | 'parent_consent' | 'council_handbook';
export interface VersionRow {
  version: number;
  status: 'draft' | 'published';
  material: boolean;
  drafted_at: string;
  published_at: string | null;
  mine: boolean;
}
export interface DiffRow {
  change: 'added' | 'removed' | 'same';
  line_no: number;
  line: string;
}

async function rows<T>(c: SupabaseClient, fn: string, args: Record<string, unknown>): Promise<T[]> {
  const { data, error } = await c.rpc(fn, args);
  return !error && Array.isArray(data) ? (data as T[]) : [];
}
async function call(c: SupabaseClient, fn: string, args: Record<string, unknown>): Promise<boolean> {
  const { error } = await c.rpc(fn, args);
  return !error;
}

/** Each is a server function that checks the admin seat and the authenticator level. Publishing needs the other adult. */
export const listVersions = (c: SupabaseClient, kind: LegalKind) => rows<VersionRow>(c, 'legal_versions', { p_kind: kind });
export const getDiff = (c: SupabaseClient, kind: LegalKind, from: number, to: number) =>
  rows<DiffRow>(c, 'legal_diff', { p_kind: kind, p_from: from, p_to: to });
export async function getDocument(c: SupabaseClient, kind: LegalKind, version: number): Promise<string | null> {
  const { data, error } = await c.rpc('legal_get', { p_kind: kind, p_version: version });
  const body = (data as { body?: unknown } | null)?.body;
  return !error && typeof body === 'string' ? body : null;
}
export const saveDraft = (c: SupabaseClient, kind: LegalKind, body: string, material: boolean) =>
  call(c, 'legal_draft_save', { p_kind: kind, p_body: body, p_material: material });
export const discardDraft = (c: SupabaseClient, kind: LegalKind) => call(c, 'legal_discard_draft', { p_kind: kind });
export const publishDraft = (c: SupabaseClient, kind: LegalKind) => call(c, 'legal_publish', { p_kind: kind });
