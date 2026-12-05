// Data side of the debates list and roster: filters in the URL, paging, and the list_debates call.
import { getSupabase } from '../../lib/supabase';
import type { Side } from './roster';

export const DEBATE_FILTERS = ['upcoming', 'live', 'past'] as const;
export type DebateFilter = (typeof DEBATE_FILTERS)[number];
export const DEBATE_PAGE_SIZE = 12;

export interface DebateRow {
  id: string;
  motion_text: string;
  starts_at: string;
  status: 'scheduled' | 'open' | 'live' | 'finished' | 'cancelled';
  judges_needed: number;
  speaker_seats_left: number;
  total: number;
}

export interface RosterEntry {
  user_id: string;
  display_name: string;
  role: 'speaker' | 'moderator' | 'judge';
  side: Side | null;
  position: number | null;
}

export interface MySignup {
  kind: 'speaker' | 'watcher' | 'judge';
  preferred_side: Side | null;
  status: 'requested' | 'confirmed' | 'withdrawn';
}

/** Unknown values in the URL fall back to "upcoming". */
export function filterFromParams(p: URLSearchParams): DebateFilter {
  const f = p.get('filter');
  return (DEBATE_FILTERS as readonly string[]).includes(f ?? '') ? (f as DebateFilter) : 'upcoming';
}

export function pageFromParams(p: URLSearchParams): number {
  const n = Number.parseInt(p.get('page') ?? '1', 10);
  return Number.isInteger(n) && n >= 1 && n <= 1000 ? n : 1;
}

export async function loadDebates(filter: DebateFilter, page: number): Promise<DebateRow[]> {
  const { data, error } = await getSupabase().rpc('list_debates', { p_filter: filter, p_page: page });
  if (error) throw error;
  return (data ?? []) as DebateRow[];
}

export async function loadRoster(debateId: string): Promise<RosterEntry[]> {
  const { data, error } = await getSupabase().rpc('debate_roster', { p_debate: debateId });
  if (error) throw error;
  return (data ?? []) as RosterEntry[];
}

export async function loadMySignup(debateId: string): Promise<MySignup | null> {
  const { data, error } = await getSupabase().rpc('my_signup', { p_debate: debateId });
  if (error) throw error;
  return ((data ?? [])[0] as MySignup | undefined) ?? null;
}

export async function loadDebate(debateId: string): Promise<Omit<DebateRow, 'total' | 'speaker_seats_left'> | null> {
  const { data, error } = await getSupabase()
    .from('debates')
    .select('id, starts_at, status, judges_needed, motions(text)')
    .eq('id', debateId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const m = (data as unknown as { motions: { text: string } | { text: string }[] | null }).motions;
  const text = Array.isArray(m) ? m[0]?.text : m?.text;
  return {
    id: data.id as string,
    motion_text: text ?? '',
    starts_at: data.starts_at as string,
    status: data.status as DebateRow['status'],
    judges_needed: data.judges_needed as number,
  };
}

/** The signed-in user's role, used only to pick which sign-up buttons to show; the server decides. */
export async function loadMyRole(): Promise<string | null> {
  const db = getSupabase();
  const { data: u } = await db.auth.getUser();
  if (!u.user) return null;
  const { data } = await db.from('profiles').select('role').eq('id', u.user.id).maybeSingle();
  return (data?.role as string | undefined) ?? null;
}

export async function loadMyId(): Promise<string | null> {
  const { data } = await getSupabase().auth.getUser();
  return data.user?.id ?? null;
}
