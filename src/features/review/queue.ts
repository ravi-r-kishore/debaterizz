import { getSupabase } from '../../lib/supabase';
import type { ReviewItemType } from './review';

export interface QueueRow {
  id: string;
  type: ReviewItemType;
  title: string;
  submittedAt: string;
  ageHours: number;
  isOwn: boolean;
  claimedByOther: boolean;
  claimedByMe: boolean;
  /** Sent to the Operator with "I'm not sure". Only the Operator can decide it. */
  escalated?: boolean;
}
export interface Preview {
  type: ReviewItemType;
  title: string;
  body: string;
  link: string | null;
}

export const UNDO_SECONDS = 120;

export type AgeChip = 'normal' | 'amber' | 'red';
// Normal under 24 hours, amber 24 to 48, red over 48 (COUNCIL-CONSOLE C-20).
export function ageChip(hours: number): AgeChip {
  if (hours >= 48) return 'red';
  if (hours >= 24) return 'amber';
  return 'normal';
}

export function ageLabel(hours: number): string {
  if (hours < 1) return 'under an hour';
  if (hours < 48) return `${hours} h`;
  return `${Math.floor(hours / 24)} days`;
}

// Next or previous row for J and K. Stays put at the ends.
export function stepIndex(current: number, delta: 1 | -1, length: number): number {
  if (length === 0) return -1;
  if (current < 0) return delta === 1 ? 0 : length - 1;
  return Math.min(length - 1, Math.max(0, current + delta));
}

export async function loadQueue(type: ReviewItemType | null, search: string): Promise<QueueRow[]> {
  const { data, error } = await getSupabase().rpc('review_queue', { p_type: type, p_search: search.trim() || null });
  if (error) throw error;
  return ((data ?? []) as Record<string, unknown>[]).map((r) => ({
    id: r.id as string,
    type: r.item_type as ReviewItemType,
    title: (r.title as string | null) ?? '',
    submittedAt: r.submitted_at as string,
    ageHours: Number(r.age_hours),
    isOwn: Boolean(r.is_own),
    claimedByOther: Boolean(r.claimed_by_other),
    claimedByMe: Boolean(r.claimed_by_me),
    escalated: Boolean(r.escalated),
  }));
}

export async function loadPreview(item: string): Promise<Preview | null> {
  const { data, error } = await getSupabase().rpc('review_preview', { p_item: item });
  if (error) throw error;
  const r = ((data ?? []) as Record<string, unknown>[])[0];
  if (!r) return null;
  return {
    type: r.item_type as ReviewItemType,
    title: (r.title as string | null) ?? '',
    body: (r.body as string | null) ?? '',
    link: (r.link as string | null) ?? null,
  };
}

export async function claimItem(item: string): Promise<void> {
  const { error } = await getSupabase().rpc('review_claim', { p_item: item });
  if (error) throw error;
}

export async function releaseItem(item: string): Promise<void> {
  const { error } = await getSupabase().rpc('review_release', { p_item: item });
  if (error) throw error;
}

export async function undoApproval(item: string): Promise<void> {
  const { error } = await getSupabase().rpc('review_undo', { p_item: item });
  if (error) throw error;
}

/** The row to open after a decision: the next one down, else the one above, else none. */
export function nextAfter(rows: { id: string }[], id: string): string | null {
  const i = rows.findIndex((r) => r.id === id);
  if (i < 0) return null;
  return rows[i + 1]?.id ?? rows[i - 1]?.id ?? null;
}
