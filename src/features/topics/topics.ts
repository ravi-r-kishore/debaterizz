import { getSupabase } from '../../lib/supabase';
import { submitForReview } from '../review/review';

export const PAGE_SIZE = 12;

export interface TopicSummary {
  id: string;
  text: string;
  category: string | null;
}
export interface TopicPage {
  topics: TopicSummary[];
  total: number;
}
export interface TopicPoint {
  id: string;
  side: 'prop' | 'opp';
  point: string;
  counterpoint: string | null;
  sourceLabel: string | null;
  sourceUrl: string | null;
}
export interface TopicDetail {
  id: string;
  text: string;
  category: string | null;
  context: string | null;
  points: TopicPoint[];
}

export const MOTION_MIN = 5;
export const MOTION_MAX = 300;
export const WHY_MAX = 200;
export const CATEGORY_MAX = 40;

/**
 * The fixed category list for new motions. Free text split one category into several chips
 * ("education" and "Education"), so the form offers these instead (UX review 2026-12-05).
 */
export const MOTION_CATEGORIES = [
  'Economics & Business',
  'Education',
  'Environment & Climate',
  'Politics & Governance',
  'Science & Innovation',
  'Social Issues',
  'Sports & Society',
  'Technology & AI',
] as const;

/** Category chips merged case-insensitively. The fixed list's spelling wins; otherwise the first one the server sent. */
export function mergeCategories(list: string[]): string[] {
  const canonical = new Map<string, string>(MOTION_CATEGORIES.map((c) => [c.toLowerCase(), c]));
  const seen = new Map<string, string>();
  for (const c of list) {
    const k = c.trim().toLowerCase();
    if (k && !seen.has(k)) seen.set(k, canonical.get(k) ?? c.trim());
  }
  return [...seen.values()];
}

export type MyMotionKind = 'draft' | 'in_review' | 'changes_requested' | 'approved' | 'rejected' | 'hidden';

export interface MyMotion {
  id: string;
  text: string;
  category: string | null;
  kind: MyMotionKind;
  reason: string | null;
}

/** Status in plain words from the motion row and its newest review decision. */
export function myMotionKind(status: string, latestState: string | null): MyMotionKind {
  if (status === 'submitted' || status === 'in_review') return 'in_review';
  if (status === 'approved') return 'approved';
  if (status === 'rejected') return 'rejected';
  if (status === 'hidden') return 'hidden';
  return latestState === 'changes_requested' ? 'changes_requested' : 'draft';
}

export function totalPages(total: number): number {
  return Math.max(1, Math.ceil(total / PAGE_SIZE));
}

/** Same limits as the database. Returns a key into the error strings, or null when fine. */
export function motionProblems(motion: string, why: string, category: string) {
  const m = motion.trim().length;
  return {
    motion: m < MOTION_MIN || m > MOTION_MAX ? ('motionShort' as const) : null,
    why: why.trim().length > WHY_MAX ? ('whyLong' as const) : null,
    category: category.trim().length > CATEGORY_MAX ? ('categoryLong' as const) : null,
  };
}

/** Only a real https link may become a clickable source. Anything else is shown as plain text. */
export function safeSourceUrl(url: string | null): string | null {
  if (!url) return null;
  try {
    return new URL(url).protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
}

export async function loadTopics(category: string | null, search: string, page: number): Promise<TopicPage> {
  const { data, error } = await getSupabase().rpc('list_topics', {
    p_category: category,
    p_search: search.trim() || null,
    p_page: page,
  });
  if (error) throw error;
  const rows = (data ?? []) as { id: string; text: string; category: string | null; total: number }[];
  return {
    topics: rows.map((r) => ({ id: r.id, text: r.text, category: r.category })),
    total: rows.length ? Number(rows[0]!.total) : 0,
  };
}

export async function loadCategories(): Promise<string[]> {
  const { data, error } = await getSupabase().rpc('list_topic_categories');
  if (error) throw error;
  return mergeCategories((data ?? []) as string[]);
}

export async function loadTopic(id: string): Promise<TopicDetail | null> {
  const sb = getSupabase();
  const { data: m, error } = await sb
    .from('motions')
    .select('id, text, category, context')
    .eq('id', id)
    .eq('status', 'approved')
    .maybeSingle();
  if (error) throw error;
  if (!m) return null;
  const { data: pts, error: e2 } = await sb
    .from('topic_points')
    .select('id, side, point, counterpoint, source_label, source_url')
    .eq('motion_id', id)
    .order('position')
    .order('created_at');
  if (e2) throw e2;
  return {
    id: m.id as string,
    text: m.text as string,
    category: (m.category as string | null) ?? null,
    context: (m.context as string | null) ?? null,
    points: ((pts ?? []) as Record<string, string | null>[]).map((p) => ({
      id: p.id as string,
      side: p.side as 'prop' | 'opp',
      point: p.point as string,
      counterpoint: p.counterpoint ?? null,
      sourceLabel: p.source_label ?? null,
      sourceUrl: p.source_url ?? null,
    })),
  };
}

/** Saves the idea, then sends it into the review queue. The author comes from the session. */
export async function proposeMotion(input: { motion: string; why: string; category: string }): Promise<void> {
  const sb = getSupabase();
  const { data: auth } = await sb.auth.getUser();
  const uid = auth.user?.id;
  if (!uid) throw new Error('not signed in');
  const { data, error } = await sb
    .from('motions')
    .insert({
      text: input.motion.trim(),
      why_good: input.why.trim() || null,
      category: input.category.trim() || null,
      submitted_by: uid,
    })
    .select('id')
    .single();
  if (error) throw error;
  await submitForReview('motion', data.id as string);
}

/** The signed-in user's own motions, newest first, with the council's latest reason. */
export async function loadMyMotions(): Promise<MyMotion[]> {
  const sb = getSupabase();
  const { data: auth } = await sb.auth.getUser();
  const uid = auth.user?.id;
  if (!uid) throw new Error('not signed in');
  const { data, error } = await sb
    .from('motions')
    .select('id, text, category, status, created_at')
    .eq('submitted_by', uid)
    .order('created_at', { ascending: false });
  if (error) throw error;
  const rows = (data ?? []) as { id: string; text: string; category: string | null; status: string }[];
  if (rows.length === 0) return [];
  const rev = await sb
    .from('review_items')
    .select('item_id, state, reason, submitted_at')
    .eq('item_type', 'motion')
    .in(
      'item_id',
      rows.map((r) => r.id),
    )
    .order('submitted_at', { ascending: false });
  if (rev.error) throw rev.error;
  const latest = new Map<string, { state: string; reason: string | null }>();
  for (const r of (rev.data ?? []) as { item_id: string; state: string; reason: string | null }[]) {
    if (!latest.has(r.item_id)) latest.set(r.item_id, r);
  }
  return rows.map((r) => {
    const l = latest.get(r.id) ?? null;
    const kind = myMotionKind(r.status, l?.state ?? null);
    return {
      id: r.id,
      text: r.text,
      category: r.category,
      kind,
      reason: kind === 'changes_requested' || kind === 'rejected' ? (l?.reason ?? null) : null,
    };
  });
}
