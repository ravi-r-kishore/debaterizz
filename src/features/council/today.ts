// Data side of the council Today and Decisions screens.
import { getSupabase } from '../../lib/supabase';
import type { ReviewItemType } from '../review/review';

export interface TodayData {
  queueCount: number;
  oldestHours: number;
  overdueCount: number;
  reportsOpen: number;
  debatesNeedRoster: number;
  codesExpiring: number;
  active: string[];
  away: { name: string; until: string }[];
}

export interface Decision {
  id: string;
  type: ReviewItemType;
  title: string;
  state: string;
  decidedAt: string;
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

export function parseToday(raw: unknown): TodayData {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const list = (v: unknown) => (Array.isArray(v) ? v : []);
  return {
    queueCount: num(r.queue_count),
    oldestHours: num(r.oldest_hours),
    overdueCount: num(r.overdue_count),
    reportsOpen: num(r.reports_open),
    debatesNeedRoster: num(r.debates_need_roster),
    codesExpiring: num(r.codes_expiring),
    active: list(r.active_members).filter((x): x is string => typeof x === 'string'),
    away: list(r.away_members).map((x) => {
      const o = (x ?? {}) as Record<string, unknown>;
      return { name: String(o.name ?? ''), until: String(o.until ?? '') };
    }),
  };
}

export async function loadToday(): Promise<TodayData> {
  const { data, error } = await getSupabase().rpc('council_today');
  if (error) throw error;
  return parseToday(data);
}

export async function setAway(until: string | null): Promise<void> {
  const { error } = await getSupabase().rpc('council_set_away', { p_until: until });
  if (error) throw error;
}

export async function loadDecisions(): Promise<Decision[]> {
  const { data, error } = await getSupabase().rpc('council_my_decisions');
  if (error) throw error;
  return ((data ?? []) as Record<string, string>[]).map((r) => ({
    id: r.id!,
    type: r.item_type as ReviewItemType,
    title: r.title ?? '',
    state: r.state!,
    decidedAt: r.decided_at!,
  }));
}
