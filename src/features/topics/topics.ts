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
  return (data ?? []) as string[];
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
