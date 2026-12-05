// Data side of the review queue's two main steps: send an item in, and decide on it. The rules
// (nobody decides their own item, a reason for anything but approve) live in the database.
// See docs/guide/REVIEW-STATES.md.
import { getSupabase } from '../../lib/supabase';

export type ReviewItemType = 'motion' | 'dossier' | 'resource' | 'blog_post' | 'photo' | 'recap';
export type ReviewState = 'pending_review' | 'approved' | 'changes_requested' | 'rejected';
export type ReviewDecision = 'approve' | 'request_changes' | 'reject';

export const MAX_REASON = 500;

// Same rule as the database: a reason is needed unless the item is approved.
export function reasonProblem(decision: ReviewDecision, reason: string): 'needed' | 'too_long' | null {
  const text = reason.trim();
  if (text.length > MAX_REASON) return 'too_long';
  if (decision !== 'approve' && text === '') return 'needed';
  return null;
}

export async function submitForReview(type: ReviewItemType, id: string): Promise<string> {
  const { data, error } = await getSupabase().rpc('submit_for_review', { p_type: type, p_id: id });
  if (error) throw error;
  return data as string;
}

export async function decideReview(item: string, decision: ReviewDecision, reason: string): Promise<void> {
  const { error } = await getSupabase().rpc('review_decide', {
    p_item: item,
    p_decision: decision,
    p_reason: reason.trim() || null,
  });
  if (error) throw error;
}
