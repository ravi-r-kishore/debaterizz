import { getSupabase } from '../../lib/supabase';
import { submitForReview } from '../review/review';
import { bodyProblems, type DossierSections } from './model';
import { createDraft, type DraftRow } from './drafts';

export type TrackerKind = 'draft' | 'in_review' | 'changes_requested' | 'approved' | 'rejected' | 'replaced';

export interface LatestReview {
  state: 'pending_review' | 'approved' | 'changes_requested' | 'rejected';
  reason: string | null;
}

/**
 * The student-facing status. The database keeps "draft" for changes requested (the work goes back
 * to the author), so the latest review round tells the two apart.
 */
export function trackerKind(status: string, latest: LatestReview | null): TrackerKind {
  if (status === 'submitted' || status === 'in_review') return 'in_review';
  if (status === 'approved') return 'approved';
  if (status === 'rejected') return 'rejected';
  if (status === 'hidden') return 'replaced';
  return latest?.state === 'changes_requested' ? 'changes_requested' : 'draft';
}

export type CheckKey = 'motion' | 'case' | 'limits' | 'links' | 'mine';

/** The submit checklist. `mine` is the student's own tick; the rest are worked out from the text. */
export function checklist(
  motion: string,
  sections: DossierSections,
  body: string,
  mine: boolean,
): Record<CheckKey, boolean> {
  const problems = bodyProblems(body);
  return {
    motion: motion.trim() !== '',
    case: sections.case_for.trim() !== '' || sections.case_against.trim() !== '',
    limits: !problems.some((p) => p !== 'bad_link'),
    links: !problems.includes('bad_link'),
    mine,
  };
}

export const allChecked = (c: Record<CheckKey, boolean>) => Object.values(c).every(Boolean);

export interface MyDossier {
  id: string;
  motion_id: string;
  motion: string;
  status: string;
  updated_at: string;
  replaces_id: string | null;
  latest: LatestReview | null;
  position: number | null;
  /** A mentor or council member marked it Faculty Verified. */
  verified?: boolean;
}

type Row = Omit<MyDossier, 'motion' | 'latest' | 'position' | 'verified'> & {
  motions: { text: string } | null;
  faculty_verified_by?: string | null;
};
type ReviewRow = { id: string; item_id: string } & LatestReview;

export async function listMyDossiers(authorId: string): Promise<MyDossier[]> {
  const sb = getSupabase();
  const { data, error } = await sb
    .from('dossiers')
    .select('id, motion_id, status, updated_at, replaces_id, faculty_verified_by, motions(text)')
    .eq('author_id', authorId)
    .order('updated_at', { ascending: false });
  if (error) throw error;
  const rows = (data ?? []) as unknown as Row[];
  if (rows.length === 0) return [];
  const reviews = await sb
    .from('review_items')
    .select('id, item_id, state, reason, submitted_at')
    .eq('item_type', 'dossier')
    .in(
      'item_id',
      rows.map((r) => r.id),
    )
    .order('submitted_at', { ascending: false });
  if (reviews.error) throw reviews.error;
  const latest = new Map<string, ReviewRow>();
  for (const r of (reviews.data ?? []) as unknown as ReviewRow[]) {
    if (!latest.has(r.item_id)) latest.set(r.item_id, r);
  }
  return Promise.all(
    rows.map(async (r) => {
      const l = latest.get(r.id) ?? null;
      let position: number | null = null;
      if (l?.state === 'pending_review') {
        const res = await sb.rpc('review_queue_position', { p_item: l.id });
        if (!res.error) position = res.data as number | null;
      }
      return {
        id: r.id,
        motion_id: r.motion_id,
        motion: r.motions?.text ?? '',
        status: r.status,
        updated_at: r.updated_at,
        replaces_id: r.replaces_id,
        latest: l ? { state: l.state, reason: l.reason } : null,
        position,
        verified: !!r.faculty_verified_by,
      };
    }),
  );
}

export const submitDossier = (id: string) => submitForReview('dossier', id);

/** Editing after approval: a new draft that replaces the approved one once it is approved. */
export async function startNewVersion(approvedId: string, authorId: string): Promise<DraftRow> {
  const { data, error } = await getSupabase()
    .from('dossiers')
    .select('motion_id, body_md, side, level')
    .eq('id', approvedId)
    .single();
  if (error) throw error;
  const { motion_id, ...rest } = data as { motion_id: string; body_md: string; side: DraftRow['side']; level: DraftRow['level'] };
  return createDraft(motion_id, authorId, { ...rest, replaces_id: approvedId });
}
