// T-065: browser side of the audience poll. The database decides who may vote and when; this file
// calls it, parses what comes back, and batches how often the screen changes.
import type { SupabaseClient } from '@supabase/supabase-js';
import { getSupabase } from '../../lib/supabase';

export const pollStrings = {
  title: 'Audience poll',
  question: 'Do you agree with the motion?',
  agree: 'Agree',
  disagree: 'Disagree',
  votedBefore: 'Your first vote is in. The second vote opens when the speeches end.',
  votedAfter: 'Thanks, your vote is in.',
  closed: 'Voting is closed.',
  hidden: 'Counts show once a few people have voted.',
  shiftTitle: 'How the room moved',
  toOpp: 'moved to Disagree',
  toProp: 'moved to Agree',
  stayed: 'stayed the same',
  closeVoting: 'Close voting',
  notNow: 'Voting is not open right now.',
  already: 'You have already voted.',
  refused: 'You cannot vote in this debate.',
  error: 'Something went wrong. Please try again.',
} as const;

export type Counts = { prop: number; opp: number };
export type Shift = { to_opp: number; to_prop: number; stayed: number };
export type PollSummary = {
  closed: boolean;
  before: Counts | null;
  after: Counts | null;
  shift: Shift | null;
  mine_before: 'prop' | 'opp' | null;
  mine_after: 'prop' | 'opp' | null;
};

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const side = (v: unknown): 'prop' | 'opp' | null => (v === 'prop' || v === 'opp' ? v : null);

function counts(v: unknown): Counts | null {
  if (typeof v !== 'object' || v === null) return null;
  const o = v as Record<string, unknown>;
  return num(o.prop) && num(o.opp) ? { prop: o.prop, opp: o.opp } : null;
}

function shift(v: unknown): Shift | null {
  if (typeof v !== 'object' || v === null) return null;
  const o = v as Record<string, unknown>;
  return num(o.to_opp) && num(o.to_prop) && num(o.stayed) ? { to_opp: o.to_opp, to_prop: o.to_prop, stayed: o.stayed } : null;
}

export function parseSummary(raw: unknown): PollSummary | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.closed !== 'boolean') return null;
  return {
    closed: o.closed,
    before: counts(o.before),
    after: counts(o.after),
    // The shift is only ever shown once voting is closed, whatever the server sent.
    shift: o.closed ? shift(o.shift) : null,
    mine_before: side(o.mine_before),
    mine_after: side(o.mine_after),
  };
}

/** Percent for the Agree side, or null when there is nothing to show. */
export function agreePercent(c: Counts | null): number | null {
  if (!c || c.prop + c.opp === 0) return null;
  return Math.round((c.prop / (c.prop + c.opp)) * 100);
}

export type VoteFailure = 'notNow' | 'already' | 'refused' | 'error';
export type VoteResult = { ok: true } | { ok: false; reason: VoteFailure };

export function failureFor(error: { code?: string; message?: string }): VoteFailure {
  if (error.code === '42501') return 'refused';
  if (error.code === 'P0001') return (error.message ?? '').includes('already voted') ? 'already' : 'notNow';
  return 'error';
}

type Db = Pick<SupabaseClient, 'rpc'>;
const done = (e: { code?: string; message?: string } | null): VoteResult => (e ? { ok: false, reason: failureFor(e) } : { ok: true });

export async function castVote(debateId: string, phase: 'before' | 'after', vote: 'prop' | 'opp', db: Db = getSupabase()): Promise<VoteResult> {
  const { error } = await db.rpc('debate_poll_cast', { p_debate: debateId, p_phase: phase, p_vote: vote });
  return done(error);
}
export async function closeVoting(debateId: string, db: Db = getSupabase()): Promise<VoteResult> {
  const { error } = await db.rpc('debate_poll_close', { p_debate: debateId });
  return done(error);
}
export async function fetchSummary(debateId: string, db: Db = getSupabase()): Promise<PollSummary> {
  const { data, error } = await db.rpc('debate_poll_summary', { p_debate: debateId });
  if (error) throw error;
  const s = parseSummary(data);
  if (!s) throw new Error('bad poll summary');
  return s;
}

/**
 * Hands the newest value to `show` at most once per `gapMs`. The first value goes straight through;
 * later ones wait for the window to end, and only the last of them is shown. Returns push and stop.
 */
export function batcher<T>(show: (v: T) => void, gapMs = 5000, now: () => number = Date.now, timers = { set: setTimeout, clear: clearTimeout }) {
  let last = -Infinity;
  let pending: { v: T } | null = null;
  let handle: ReturnType<typeof setTimeout> | null = null;
  const flush = () => {
    handle = null;
    if (pending) {
      const { v } = pending;
      pending = null;
      last = now();
      show(v);
    }
  };
  return {
    push(v: T) {
      const wait = last + gapMs - now();
      if (wait <= 0 && handle === null) {
        last = now();
        show(v);
      } else {
        pending = { v };
        handle ??= timers.set(flush, Math.max(wait, 0));
      }
    },
    stop() {
      pending = null;
      if (handle !== null) timers.clear(handle);
      handle = null;
    },
  };
}

type ChannelLike = {
  on: (type: 'broadcast', filter: { event: string }, cb: (m: { payload: unknown }) => void) => ChannelLike;
  subscribe: (cb?: (status: string) => void) => unknown;
};
type RealtimeDb = {
  channel: (name: string, opts: { config: { private: boolean } }) => ChannelLike;
  removeChannel: (c: never) => unknown;
};

/** Public counts only (no personal vote). Returns a stop function. */
export function listenPoll(
  debateId: string,
  onSummary: (s: PollSummary) => void,
  onStatus: (s: string) => void = () => undefined,
  db: RealtimeDb = getSupabase() as unknown as RealtimeDb,
): () => void {
  const channel = db
    .channel(`debate:${debateId}:poll`, { config: { private: true } })
    .on('broadcast', { event: 'poll' }, (m) => {
      const p = m.payload as { debate_id?: unknown } | null;
      if (!p || p.debate_id !== debateId) return;
      const s = parseSummary(p);
      if (s) onSummary(s);
    })
    .subscribe(onStatus);
  return () => {
    db.removeChannel(channel as never);
  };
}
