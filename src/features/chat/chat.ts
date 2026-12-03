// T-064: browser side of the side panel (chat and source links). The database enforces every rule
// (slow mode, filter, mute, https-only links, blocked domains); this file calls it, keeps the live
// list in step with broadcasts, and turns errors into plain words.
import type { SupabaseClient } from '@supabase/supabase-js';
import { getSupabase } from '../../lib/supabase';

export const chatStrings = {
  tabChat: 'Chat',
  tabLinks: 'Links',
  chatLabel: 'Message',
  send: 'Send',
  placeholder: 'Say something kind and on topic',
  empty: 'No messages yet.',
  linksEmpty: 'No links yet.',
  linkTitle: 'Short title',
  linkUrl: 'Link (starts with https://)',
  addLink: 'Share link',
  pause: 'Pause feed',
  resume: 'Resume feed',
  paused: 'Feed paused. New messages are waiting.',
  remove: 'Remove',
  mute: 'Mute for 30 minutes',
  slow: 'Slow mode is on. Wait a few seconds.',
  filtered: 'That message uses a word we do not allow.',
  tooMany: 'You are sending a lot of messages. Please wait a minute.',
  muted: 'You cannot post right now.',
  closed: 'Chat is open only while the debate is live.',
  badLink: 'Links must start with https:// and go to a website we allow.',
  tooManyLinks: 'You have shared the most links allowed.',
  refused: 'You cannot do that in this debate.',
  error: 'Something went wrong. Please try again.',
  maxLength: 300,
} as const;

export type ChatMessage = { id: string; debate_id: string; user_id: string; name: string; text: string; at: string };
export type SourceLink = { id: string; debate_id: string; user_id: string; name: string; title: string; url: string; at: string };
export type ChatFailure = 'slow' | 'filtered' | 'tooMany' | 'muted' | 'closed' | 'badLink' | 'tooManyLinks' | 'refused' | 'error';
export type ChatResult = { ok: true } | { ok: false; reason: ChatFailure };

const isStr = (v: unknown): v is string => typeof v === 'string';

export function parseMessage(raw: unknown): ChatMessage | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const o = raw as Record<string, unknown>;
  if (![o.id, o.debate_id, o.user_id, o.name, o.text, o.at].every(isStr)) return null;
  return o as unknown as ChatMessage;
}

export function parseLink(raw: unknown): SourceLink | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const o = raw as Record<string, unknown>;
  if (![o.id, o.debate_id, o.user_id, o.name, o.title, o.url, o.at].every(isStr)) return null;
  return safeUrl(o.url as string) ? (o as unknown as SourceLink) : null;
}

export const parseMessages = (raw: unknown): ChatMessage[] =>
  Array.isArray(raw) ? raw.map(parseMessage).filter((m): m is ChatMessage => m !== null) : [];
export const parseLinks = (raw: unknown): SourceLink[] =>
  Array.isArray(raw) ? raw.map(parseLink).filter((l): l is SourceLink => l !== null) : [];

/** Same rule as the database: https only, no spaces, no credentials. A second wall at display time. */
export function safeUrl(url: string): boolean {
  if (url.length > 500 || /\s/.test(url)) return false;
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && u.username === '' && u.password === '' && u.hostname.includes('.');
  } catch {
    return false;
  }
}

const KEEP = 200;

export type ChatState = { messages: ChatMessage[]; links: SourceLink[] };
export type ChatEvent =
  | { type: 'msg'; message: ChatMessage }
  | { type: 'del'; id: string }
  | { type: 'link'; link: SourceLink }
  | { type: 'unlink'; id: string }
  | { type: 'load'; messages: ChatMessage[]; links: SourceLink[] };

export function applyEvent(s: ChatState, e: ChatEvent): ChatState {
  switch (e.type) {
    case 'load':
      return { messages: e.messages.slice(-KEEP), links: e.links };
    case 'msg':
      return s.messages.some((m) => m.id === e.message.id)
        ? s
        : { ...s, messages: [...s.messages, e.message].slice(-KEEP) };
    case 'del':
      return { ...s, messages: s.messages.filter((m) => m.id !== e.id) };
    case 'link':
      return s.links.some((l) => l.id === e.link.id) ? s : { ...s, links: [...s.links, e.link] };
    case 'unlink':
      return { ...s, links: s.links.filter((l) => l.id !== e.id) };
  }
}

export function failureFor(error: { code?: string; message?: string }): ChatFailure {
  const msg = error.message ?? '';
  if (error.code === '42501') return 'refused';
  if (error.code === '23514') return 'badLink';
  if (error.code === 'P0001') {
    if (msg.includes('slow mode')) return 'slow';
    if (msg.includes('word we do not')) return 'filtered';
    if (msg.includes('too many messages')) return 'tooMany';
    if (msg.includes('most links')) return 'tooManyLinks';
    if (msg.includes('only open while')) return 'closed';
  }
  return 'error';
}

type Db = Pick<SupabaseClient, 'rpc'>;
const done = (error: { code?: string; message?: string } | null): ChatResult =>
  error ? { ok: false, reason: failureFor(error) } : { ok: true };

export async function sendMessage(debateId: string, text: string, db: Db = getSupabase()): Promise<ChatResult> {
  const { error } = await db.rpc('chat_send', { p_debate: debateId, p_text: text });
  return done(error);
}
export async function addLink(debateId: string, title: string, url: string, db: Db = getSupabase()): Promise<ChatResult> {
  if (!safeUrl(url)) return { ok: false, reason: 'badLink' };
  const { error } = await db.rpc('link_add', { p_debate: debateId, p_title: title, p_url: url });
  return done(error);
}
export async function deleteMessage(id: string, db: Db = getSupabase()): Promise<ChatResult> {
  const { error } = await db.rpc('chat_delete', { p_id: id });
  return done(error);
}
export async function removeLink(id: string, db: Db = getSupabase()): Promise<ChatResult> {
  const { error } = await db.rpc('link_remove', { p_id: id });
  return done(error);
}
export async function muteUser(debateId: string, userId: string, minutes: number, db: Db = getSupabase()): Promise<ChatResult> {
  const { error } = await db.rpc('chat_mute', { p_debate: debateId, p_user: userId, p_minutes: minutes });
  return done(error);
}
export async function fetchPanel(debateId: string, db: Db = getSupabase()): Promise<{ messages: ChatMessage[]; links: SourceLink[] }> {
  const [m, l] = await Promise.all([db.rpc('chat_list', { p_debate: debateId }), db.rpc('link_list', { p_debate: debateId })]);
  if (m.error) throw m.error;
  if (l.error) throw l.error;
  return { messages: parseMessages(m.data), links: parseLinks(l.data) };
}

type RealtimeDb = {
  channel: (name: string, opts: { config: { private: boolean } }) => ChannelLike;
  removeChannel: (c: never) => unknown;
};
type ChannelLike = {
  on: (type: 'broadcast', filter: { event: string }, cb: (m: { payload: unknown }) => void) => ChannelLike;
  subscribe: (cb?: (status: string) => void) => unknown;
};

/** Listens for new and removed messages and links. Returns a stop function. */
export function listenPanel(
  debateId: string,
  onEvent: (e: ChatEvent) => void,
  onStatus: (s: string) => void = () => undefined,
  db: RealtimeDb = getSupabase() as unknown as RealtimeDb,
): () => void {
  const mine = (p: unknown): p is Record<string, unknown> =>
    typeof p === 'object' && p !== null && (p as { debate_id?: unknown }).debate_id === debateId;
  const channel = db
    .channel(`debate:${debateId}:chat`, { config: { private: true } })
    .on('broadcast', { event: 'msg' }, (m) => {
      const message = mine(m.payload) ? parseMessage(m.payload) : null;
      if (message) onEvent({ type: 'msg', message });
    })
    .on('broadcast', { event: 'del' }, (m) => {
      if (mine(m.payload) && isStr(m.payload.id)) onEvent({ type: 'del', id: m.payload.id });
    })
    .on('broadcast', { event: 'link' }, (m) => {
      const link = mine(m.payload) ? parseLink(m.payload) : null;
      if (link) onEvent({ type: 'link', link });
    })
    .on('broadcast', { event: 'unlink' }, (m) => {
      if (mine(m.payload) && isStr(m.payload.id)) onEvent({ type: 'unlink', id: m.payload.id });
    })
    .subscribe(onStatus);
  return () => {
    db.removeChannel(channel as never);
  };
}
