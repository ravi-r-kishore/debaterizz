// T-063: browser side of the POI and open-floor queue. The database decides everything; this file
// only calls it, checks replies, and maps errors to plain words.
import type { SupabaseClient } from '@supabase/supabase-js';
import { getSupabase } from '../../lib/supabase';

export const poiStrings = {
  title: 'Points of information',
  floorTitle: 'Open floor',
  ask: 'Ask a POI',
  askFloor: 'Join the open floor',
  accept: 'Accept',
  decline: 'Decline',
  offer: 'Give the floor',
  taken: 'Done',
  withdraw: 'Cancel my request',
  empty: 'Nobody is waiting.',
  shortcutHint: 'Press P to ask a POI',
  tooSoon: 'Please wait a moment before asking again.',
  alreadyOpen: 'You already have a request waiting.',
  notNow: 'POIs are not allowed right now. They are closed in the first and last minute of a speech, and in replies.',
  notYourTeam: 'POIs come from the other team.',
  refused: 'You cannot do that in this debate.',
  error: 'Something went wrong. Please try again.',
} as const;

export type PoiItem = {
  id: string;
  kind: 'poi' | 'floor';
  status: 'waiting' | 'offered';
  at: string;
  from_id: string;
  from_name: string;
  to_id: string | null;
  to_name: string | null;
};

export type PoiFailure = 'tooSoon' | 'alreadyOpen' | 'notNow' | 'notYourTeam' | 'refused' | 'closed' | 'error';
export type PoiResult = { ok: true } | { ok: false; reason: PoiFailure };

export function parseQueue(raw: unknown): PoiItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((r): r is PoiItem => {
    if (typeof r !== 'object' || r === null) return false;
    const o = r as Record<string, unknown>;
    return (
      typeof o.id === 'string' &&
      (o.kind === 'poi' || o.kind === 'floor') &&
      (o.status === 'waiting' || o.status === 'offered') &&
      typeof o.from_id === 'string' &&
      typeof o.from_name === 'string'
    );
  });
}

/** The database's message tells the cases apart; the code alone is shared by all of them. */
export function failureFor(error: { code?: string; message?: string }): PoiFailure {
  const msg = error.message ?? '';
  if (error.code === '42501') return 'refused';
  if (error.code === 'P0001') {
    if (msg.includes('too soon') || msg.includes('used all')) return 'tooSoon';
    if (msg.includes('already have a request')) return 'alreadyOpen';
    if (msg.includes('other team')) return 'notYourTeam';
    if (msg.includes('already closed')) return 'closed';
    return 'notNow';
  }
  return 'error';
}

type Db = Pick<SupabaseClient, 'rpc'>;

export async function askPoi(debateId: string, kind: 'poi' | 'floor', db: Db = getSupabase()): Promise<PoiResult> {
  const { error } = await db.rpc('poi_request', { p_debate: debateId, p_kind: kind });
  return error ? { ok: false, reason: failureFor(error) } : { ok: true };
}

export async function answerPoi(
  id: string,
  action: 'accept' | 'decline' | 'offer' | 'withdraw',
  db: Db = getSupabase(),
): Promise<PoiResult> {
  const { error } = await db.rpc('poi_respond', { p_id: id, p_action: action });
  return error ? { ok: false, reason: failureFor(error) } : { ok: true };
}

export async function fetchQueue(debateId: string, db: Db = getSupabase()): Promise<PoiItem[]> {
  const { data, error } = await db.rpc('poi_list', { p_debate: debateId });
  if (error) throw error;
  return parseQueue(data);
}

type RealtimeDb = {
  channel: (name: string, opts: { config: { private: boolean } }) => {
    on: (type: 'broadcast', filter: { event: string }, cb: (m: { payload: unknown }) => void) => {
      subscribe: (cb?: (status: string) => void) => unknown;
    };
  };
  removeChannel: (c: never) => unknown;
};

/** Every message carries the whole queue, so a missed one is repaired by the next. Returns a stop function. */
export function listenQueue(
  debateId: string,
  onQueue: (q: PoiItem[]) => void,
  onStatus: (s: string) => void = () => undefined,
  db: RealtimeDb = getSupabase() as unknown as RealtimeDb,
): () => void {
  const channel = db
    .channel(`debate:${debateId}:poi`, { config: { private: true } })
    .on('broadcast', { event: 'poi' }, (m) => {
      const p = m.payload as { debate_id?: unknown; queue?: unknown } | null;
      if (p && p.debate_id === debateId) onQueue(parseQueue(p.queue));
    })
    .subscribe(onStatus);
  return () => {
    db.removeChannel(channel as never);
  };
}

type KeyLike = {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  target?: { tagName?: string; isContentEditable?: boolean } | null;
};

/** The P shortcut: plain P, and not while typing in a box. */
export function isPoiShortcut(e: KeyLike): boolean {
  if (e.key !== 'p' && e.key !== 'P') return false;
  if (e.ctrlKey || e.metaKey || e.altKey) return false;
  const tag = e.target?.tagName?.toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) return false;
  return true;
}
