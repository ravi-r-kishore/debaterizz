// T-061: the browser side of the shared timer. The server holds the state; this file turns a server
// reply into the T-060 state, works out the clock offset, and lets the page count locally.
import type { SupabaseClient } from '@supabase/supabase-js';
import { getSupabase } from '../../lib/supabase';
import type { PresetName } from '../../lib/wsdc/presets';
import { view, type TimerState, type TimerView } from '../../lib/wsdc/timer';

export const timerStrings = {
  start: 'Start speech',
  pause: 'Pause',
  resume: 'Resume',
  next: 'Next speech',
  reset: 'Back to zero',
  reconnecting: 'Reconnecting to the timer…',
  refused: 'Only the moderator can control the timer.',
  closed: 'This debate is over.',
  error: 'The timer could not be changed. Please try again.',
} as const;

export type ServerTimer = {
  debate_id: string;
  preset: PresetName;
  status: TimerState['status'];
  index: number;
  elapsed_ms: number;
  started_at_ms: number | null;
  server_now_ms: number;
};

export type TimerAction = 'start' | 'pause' | 'resume' | 'next' | 'reset' | 'set_preset';

const STATUSES = ['idle', 'running', 'paused', 'finished'];

/** Checks a reply from the server (or the channel) before it is trusted. */
export function parseServerTimer(raw: unknown): ServerTimer | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
  if (typeof r.debate_id !== 'string') return null;
  if (r.preset !== 'standard' && r.preset !== 'short') return null;
  if (typeof r.status !== 'string' || !STATUSES.includes(r.status)) return null;
  if (!num(r.index) || !num(r.elapsed_ms) || !num(r.server_now_ms)) return null;
  if (r.started_at_ms !== null && !num(r.started_at_ms)) return null;
  return r as unknown as ServerTimer;
}

/** How far this browser's clock is ahead of the server's. Take the reply's midpoint as the server time. */
export function clockOffset(serverNowMs: number, sentAt: number, receivedAt: number): number {
  return (sentAt + receivedAt) / 2 - serverNowMs;
}

/**
 * The T-060 state, with startedAt moved onto this browser's clock so that
 * `view(state, Date.now())` agrees with every other browser.
 */
export function toTimerState(s: ServerTimer, offsetMs: number, protectedMs: number): TimerState {
  return {
    preset: s.preset,
    protectedMs,
    index: s.index,
    status: s.status,
    elapsedBeforeMs: s.elapsed_ms,
    startedAt: s.status === 'running' && s.started_at_ms !== null ? s.started_at_ms + offsetMs : null,
  };
}

export function localView(s: ServerTimer, offsetMs: number, protectedMs: number, now: number): TimerView {
  return view(toTimerState(s, offsetMs, protectedMs), now);
}

type Db = Pick<SupabaseClient, 'rpc'>;

export async function fetchTimer(
  debateId: string,
  db: Db = getSupabase(),
  clock: () => number = Date.now,
): Promise<{ timer: ServerTimer; offsetMs: number }> {
  const sent = clock();
  const { data, error } = await db.rpc('get_timer', { p_debate: debateId });
  const received = clock();
  if (error) throw error;
  const timer = parseServerTimer(data);
  if (!timer) throw new Error('bad timer reply');
  return { timer, offsetMs: clockOffset(timer.server_now_ms, sent, received) };
}

export async function controlTimer(
  debateId: string,
  action: TimerAction,
  preset: PresetName | null = null,
  db: Db = getSupabase(),
  clock: () => number = Date.now,
): Promise<{ result: 'ok'; timer: ServerTimer; offsetMs: number } | { result: 'refused' | 'closed' | 'error' }> {
  const sent = clock();
  const { data, error } = await db.rpc('timer_control', { p_debate: debateId, p_action: action, p_preset: preset });
  const received = clock();
  if (error) {
    if (error.code === '42501') return { result: 'refused' };
    if (error.code === 'P0001') return { result: 'closed' };
    return { result: 'error' };
  }
  const timer = parseServerTimer(data);
  if (!timer) return { result: 'error' };
  return { result: 'ok', timer, offsetMs: clockOffset(timer.server_now_ms, sent, received) };
}

type RealtimeDb = {
  channel: (name: string, opts: { config: { private: boolean } }) => {
    on: (type: 'broadcast', filter: { event: string }, cb: (m: { payload: unknown }) => void) => {
      subscribe: (cb?: (status: string) => void) => unknown;
    };
  };
  removeChannel: (c: never) => unknown;
};

/**
 * Listens on the private channel. Every message is a full state, so a missed one is repaired by the
 * next. `onStatus` is called with the channel status; on a fresh SUBSCRIBED the caller should call
 * fetchTimer again so a reconnect restores the state. Keep the clock offset from fetchTimer or
 * controlTimer: a broadcast's own delay would skew it. Returns a stop function.
 */
export function listenTimer(
  debateId: string,
  onTimer: (t: ServerTimer, receivedAt: number) => void,
  onStatus: (s: string) => void = () => undefined,
  db: RealtimeDb = getSupabase() as unknown as RealtimeDb,
  clock: () => number = Date.now,
): () => void {
  const channel = db
    .channel(`debate:${debateId}:timer`, { config: { private: true } })
    .on('broadcast', { event: 'timer' }, (m) => {
      const t = parseServerTimer(m.payload);
      if (t && t.debate_id === debateId) onTimer(t, clock());
    })
    .subscribe(onStatus);
  return () => {
    db.removeChannel(channel as never);
  };
}
