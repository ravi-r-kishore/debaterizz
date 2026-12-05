// Data side of the parent dashboard: children, XP history, export and delete. Every call checks the
// family link in the database.
import type { SupabaseClient } from '@supabase/supabase-js';
import { makeZip } from './zip';
import type { parentStrings } from './strings';

type Db = Pick<SupabaseClient, 'rpc'>;
export type ParentResult = keyof typeof parentStrings.results;

function mapError(code: string | undefined): ParentResult {
  if (code === '42501') return 'not_allowed';
  if (code === 'P0001') return 'confirm';
  return 'error';
}

export interface ChildRow {
  child_id: string;
  display_name: string;
  grade: number | null;
  status: string;
  consent: { photo?: boolean; chat?: boolean; leaderboard?: boolean };
  consented_at: string | null;
  revoked_at: string | null;
}

export async function listChildren(db: Db): Promise<{ rows: ChildRow[]; result: ParentResult }> {
  const { data, error } = await db.rpc('parent_children');
  if (error) return { rows: [], result: mapError(error.code) };
  return { rows: (data ?? []) as ChildRow[], result: 'ok' };
}

export async function childXp(db: Db, childId: string) {
  const { data, error } = await db.rpc('parent_child_xp', { p_child: childId });
  if (error) return { rows: [], result: mapError(error.code) };
  return { rows: (data ?? []) as { kind: string; points: number; at: string }[], result: 'ok' as const };
}

/** Returns the zip (export.json and README.md) or an error code. */
export async function exportChild(db: Db, childId: string): Promise<{ zip: Uint8Array | null; result: ParentResult }> {
  const { data, error } = await db.rpc('parent_export_child', { p_child: childId });
  if (error || !data) return { zip: null, result: mapError(error?.code) };
  const { markdown, ...rest } = data as Record<string, unknown> & { markdown: string };
  return {
    zip: makeZip([
      { name: 'export.json', text: JSON.stringify(rest, null, 2) },
      { name: 'README.md', text: String(markdown) },
    ]),
    result: 'ok',
  };
}

export async function deleteChild(db: Db, childId: string, confirmWord: string): Promise<ParentResult> {
  if (confirmWord !== 'DELETE') return 'confirm';
  const { error } = await db.rpc('parent_delete_child', { p_child: childId, p_confirm: confirmWord });
  return error ? mapError(error.code) : 'ok';
}
