// Data side of Insights. Small counts arrive already hidden from the database.
import { getSupabase } from '../../lib/supabase';
import { insightsStrings as t } from './strings';

export type Band = 'junior' | 'senior' | null;
export interface InsightRow {
  date: string;
  metric: string;
  band: Band;
  value: number | null; // null means "fewer than 5"
  small: boolean;
}
export interface InsightGroup {
  id: keyof typeof t.groups;
  title: string;
  rows: InsightRow[];
}

const GROUPS: Record<string, string[]> = {
  reach: ['students_registered', 'students_active_30d'],
  consent: ['consents_active', 'consents_revoked', 'consent_photo_on', 'consent_chat_on', 'consent_leaderboard_on'],
  debates: ['debates_held_7d', 'debates_held_total', 'students_joined_one', 'students_returned'],
  content: ['motions_proposed', 'motions_approved', 'motions_rejected', 'dossiers_approved', 'resources_added', 'topic_votes_cast'],
  review: ['review_waiting', 'review_oldest_hours', 'review_decided_48h_share'],
  safety: ['reports_opened_7d', 'reports_open_over_24h', 'chat_blocked_7d'],
  engagement: ['xp_awarded_7d', 'badges_earned_7d', 'streak_holders'],
};

// The server already blanks small counts. This keeps that true even if a row arrives with a number and the small flag.
export function parseInsights(raw: unknown): InsightRow[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((r) => {
    const o = (r ?? {}) as Record<string, unknown>;
    const small = o.small === true;
    return {
      date: String(o.date ?? ''),
      metric: String(o.metric ?? ''),
      band: o.band === 'junior' || o.band === 'senior' ? o.band : null,
      value: small || typeof o.value !== 'number' ? null : o.value,
      small,
    };
  });
}

export function groupInsights(rows: InsightRow[]): InsightGroup[] {
  const known = new Set(Object.values(GROUPS).flat());
  const out: InsightGroup[] = Object.entries(GROUPS).map(([id, metrics]) => ({
    id: id as InsightGroup['id'],
    title: t.groups[id as keyof typeof t.groups],
    rows: rows.filter((r) => metrics.includes(r.metric)),
  }));
  const other = rows.filter((r) => !known.has(r.metric));
  if (other.length > 0) out.push({ id: 'other', title: t.groups.other, rows: other });
  return out.filter((g) => g.rows.length > 0);
}

export function metricLabel(metric: string): string {
  return t.metrics[metric] ?? metric;
}

export function valueText(row: InsightRow): string {
  if (row.value === null) return t.fewerThan5;
  if (row.metric === 'review_oldest_hours') return t.hours(row.value);
  if (row.metric === 'review_decided_48h_share') return t.percent(row.value);
  return row.value.toLocaleString('en-IN');
}

export async function loadInsights(): Promise<InsightRow[]> {
  const { data, error } = await getSupabase().rpc('insights_read');
  if (error) throw error;
  return parseInsights(data);
}
