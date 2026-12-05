// Data side of the review extras. See docs/guide/REVIEW-STATES.md.
import { getSupabase } from '../../lib/supabase';
import type { AuthorNote } from './AuthorFeedback';
import type { ReviewComment } from './ExtrasPanel';

async function call(fn: string, args: Record<string, unknown>): Promise<unknown> {
  const { data, error } = await getSupabase().rpc(fn, args);
  if (error) throw error;
  return data;
}

export const addComment = (item: string, section: string, body: string) =>
  call('review_comment_add', { p_item: item, p_section: section, p_body: body }).then(() => undefined);

export const fixTypos = (item: string, body: string) =>
  call('review_fix_typos', { p_item: item, p_body: body }).then(() => undefined);

export const escalateItem = (item: string, note: string) =>
  call('review_escalate', { p_item: item, p_note: note }).then(() => undefined);

export async function loadComments(item: string): Promise<ReviewComment[]> {
  const data = (await call('review_comments_for_item', { p_item: item })) as Record<string, unknown>[] | null;
  return (data ?? []).map((r) => ({
    id: Number(r.id),
    section: r.section as string,
    body: r.body as string,
    isMine: Boolean(r.is_mine),
  }));
}

export async function loadMyFeedback(dossier: string): Promise<AuthorNote[]> {
  const data = (await call('my_dossier_feedback', { p_dossier: dossier })) as Record<string, unknown>[] | null;
  return (data ?? []).map((r) => ({
    section: r.section as string,
    body: r.body as string,
    createdAt: r.created_at as string,
  }));
}

export const undoCouncilEdit = (dossier: string) =>
  call('dossier_undo_council_edit', { p_dossier: dossier }).then(() => undefined);
