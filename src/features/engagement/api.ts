// Data side of badges, leaderboard, XP and streaks.
import type { SupabaseClient } from '@supabase/supabase-js';

export interface BadgeRow {
  id: string;
  name: string;
  description: string;
  earned: boolean;
}
export interface BoardRow {
  name: string;
  xp: number;
  badges: number;
}
export type Scope = 'global' | 'week';

export async function loadBadges(supabase: SupabaseClient): Promise<BadgeRow[]> {
  const { data, error } = await supabase.rpc('badge_gallery');
  if (error) throw error;
  return ((data ?? []) as BadgeRow[]).map((b) => ({
    id: b.id,
    name: b.name,
    description: b.description,
    earned: b.earned,
  }));
}

/** The server decides who appears (parent opt-in). Only name, XP and badge count are kept. */
export async function loadLeaderboard(supabase: SupabaseClient, scope: Scope): Promise<BoardRow[]> {
  const { data, error } = await supabase.rpc('leaderboard', { p_scope: scope });
  if (error) throw error;
  return ((data ?? []) as BoardRow[]).map((r) => ({ name: r.name, xp: Number(r.xp), badges: Number(r.badges) }));
}

export async function loadMyProgress(supabase: SupabaseClient): Promise<{ xp: number; streakWeeks: number }> {
  const [streak, events] = await Promise.all([
    supabase.rpc('my_streak'),
    supabase.from('xp_events').select('points'),
  ]);
  if (streak.error || events.error) throw streak.error ?? events.error;
  const xp = ((events.data ?? []) as { points: number }[]).reduce((n, e) => n + e.points, 0);
  return { xp, streakWeeks: Number(streak.data ?? 0) };
}

export async function freezeThisWeek(supabase: SupabaseClient): Promise<boolean> {
  const { error } = await supabase.rpc('set_exam_week_freeze');
  return !error;
}
