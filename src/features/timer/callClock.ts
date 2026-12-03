// T-062: the call clock. Meet ends a free call at 60 minutes (PRD 3.4). Pure functions; time is passed in.
import type { SupabaseClient } from '@supabase/supabase-js';
import { getSupabase } from '../../lib/supabase';
import { clockOffset } from './sharedTimer';

export const CALL_LIMIT_MS = 60 * 60_000;
export const WARN_AT_MS = 50 * 60_000;
export const FINAL_WARN_AT_MS = 55 * 60_000;

export const callClockStrings = {
  label: 'Call clock',
  start: 'The Meet call has started',
  notStarted: 'Start this when the Meet call begins.',
  clear: 'Clear the call clock',
  warn: 'About 10 minutes left on the Meet call.',
  finalWarn: 'About 5 minutes left. Meet will end the call at 60 minutes.',
  ended: 'The Meet call has probably ended.',
  restartGuide:
    'If Meet ends the call: the moderator opens the same Meet link and starts a new call, then everyone joins again. The timer here keeps its place.',
  refused: 'Only the moderator can change the call clock.',
  closed: 'This debate is over.',
  error: 'Something went wrong. Please try again.',
} as const;

export type CallClockServer = { running: boolean; started_at_ms: number | null; server_now_ms: number };
export type CallLevel = 'idle' | 'ok' | 'warn' | 'final' | 'ended';
export type CallView = { level: CallLevel; elapsedMs: number; remainingMs: number; message: string | null };

export function parseCallClock(raw: unknown): CallClockServer | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.running !== 'boolean' || typeof r.server_now_ms !== 'number') return null;
  if (r.started_at_ms !== null && typeof r.started_at_ms !== 'number') return null;
  if (r.running && r.started_at_ms === null) return null;
  return r as unknown as CallClockServer;
}

/** `now` is this browser's clock; `offsetMs` is how far ahead of the server it is. */
export function callView(s: CallClockServer, offsetMs: number, now: number): CallView {
  if (!s.running || s.started_at_ms === null) return { level: 'idle', elapsedMs: 0, remainingMs: CALL_LIMIT_MS, message: null };
  const elapsedMs = Math.max(0, now - offsetMs - s.started_at_ms);
  const remainingMs = Math.max(0, CALL_LIMIT_MS - elapsedMs);
  if (elapsedMs >= CALL_LIMIT_MS) return { level: 'ended', elapsedMs, remainingMs, message: callClockStrings.ended };
  if (elapsedMs >= FINAL_WARN_AT_MS) return { level: 'final', elapsedMs, remainingMs, message: callClockStrings.finalWarn };
  if (elapsedMs >= WARN_AT_MS) return { level: 'warn', elapsedMs, remainingMs, message: callClockStrings.warn };
  return { level: 'ok', elapsedMs, remainingMs, message: null };
}

type Db = Pick<SupabaseClient, 'rpc'>;

export async function fetchCallClock(debateId: string, db: Db = getSupabase(), clock: () => number = Date.now) {
  const sent = clock();
  const { data, error } = await db.rpc('get_call_clock', { p_debate: debateId });
  const received = clock();
  if (error) throw error;
  const s = parseCallClock(data);
  if (!s) throw new Error('bad call clock reply');
  return { clock: s, offsetMs: clockOffset(s.server_now_ms, sent, received) };
}

export async function setCallClock(
  debateId: string,
  action: 'start' | 'clear',
  db: Db = getSupabase(),
  clock: () => number = Date.now,
): Promise<{ result: 'ok'; clock: CallClockServer; offsetMs: number } | { result: 'refused' | 'closed' | 'error' }> {
  const sent = clock();
  const { data, error } = await db.rpc('call_clock', { p_debate: debateId, p_action: action });
  const received = clock();
  if (error) {
    if (error.code === '42501') return { result: 'refused' };
    if (error.code === 'P0001') return { result: 'closed' };
    return { result: 'error' };
  }
  const s = parseCallClock(data);
  if (!s) return { result: 'error' };
  return { result: 'ok', clock: s, offsetMs: clockOffset(s.server_now_ms, sent, received) };
}
