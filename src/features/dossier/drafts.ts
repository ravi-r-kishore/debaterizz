// Data side of dossier drafts: create, save, list. The database limits each author to 10 drafts.
import { getSupabase } from '../../lib/supabase';
import type { DraftPayload } from './autosave';

export const MAX_DRAFTS = 10;

export interface DraftRow extends DraftPayload {
  id: string;
  motion_id: string;
  status: string;
  updated_at: string;
}

export interface VersionRow {
  version: number;
  body_md: string;
  at: string;
  kind: 'author' | 'council_edit';
}

const COLS = 'id, motion_id, body_md, side, level, status, updated_at';

export async function createDraft(motionId: string, authorId: string, start?: Partial<DraftPayload> & { replaces_id?: string }): Promise<DraftRow> {
  const { data, error } = await getSupabase()
    .from('dossiers')
    .insert({ motion_id: motionId, author_id: authorId, status: 'draft', ...start })
    .select(COLS)
    .single();
  if (error) throw error;
  return data as DraftRow;
}

export async function saveDraft(id: string, p: DraftPayload): Promise<void> {
  const { error } = await getSupabase().from('dossiers').update(p).eq('id', id);
  if (error) throw error;
}

export async function listMyDrafts(authorId: string): Promise<DraftRow[]> {
  const { data, error } = await getSupabase()
    .from('dossiers')
    .select(COLS)
    .eq('author_id', authorId)
    .eq('status', 'draft')
    .order('updated_at', { ascending: false })
    .limit(MAX_DRAFTS);
  if (error) throw error;
  return (data ?? []) as DraftRow[];
}

export async function listVersions(dossierId: string): Promise<VersionRow[]> {
  const { data, error } = await getSupabase()
    .from('dossier_versions')
    .select('version, body_md, at, kind')
    .eq('dossier_id', dossierId)
    .order('version', { ascending: false });
  if (error) throw error;
  return (data ?? []) as VersionRow[];
}

/**
 * "Use as a starting point" (PRD 5.3): copies a dossier the student can already read into a new
 * draft of their own. The database still enforces the 10-draft cap.
 */
export async function useAsStartingPoint(sourceId: string, authorId: string): Promise<DraftRow> {
  const { data, error } = await getSupabase()
    .from('dossiers')
    .select('motion_id, body_md, side, level')
    .eq('id', sourceId)
    .single();
  if (error) throw error;
  const src = data as { motion_id: string } & DraftPayload;
  return createDraft(src.motion_id, authorId, { body_md: src.body_md, side: src.side, level: src.level });
}
