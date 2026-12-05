// Data side of the Meet link: read through get_meet_link, saved through set_meet_link.
import type { SupabaseClient } from '@supabase/supabase-js';
import { getSupabase } from '../../lib/supabase';

type Db = Pick<SupabaseClient, 'rpc'>;

export const meetStrings = {
  title: 'Google Meet',
  open: 'Open Meet',
  opensNewTab: 'opens in a new tab',
  banner: 'Join with your microphone and camera off. Use your portal display name. The moderator will let you in.',
  notYet: 'The moderator has not added the Meet link yet.',
  label: 'Meet link (from the moderator)',
  hint: 'It looks like https://meet.google.com/abc-defg-hij. Turn Quick access off and admit only people on the roster.',
  save: 'Save link',
  clear: 'Remove link',
  saved: 'Link saved.',
  cleared: 'Link removed.',
  invalid: 'That is not a Google Meet link. Paste the address exactly, for example https://meet.google.com/abc-defg-hij',
  refused: 'You cannot change the link for this debate.',
  closed: 'This debate is over, so the link cannot be changed.',
  error: 'Something went wrong. Please try again.',
} as const;

const MEET = /^https:\/\/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}$/;

/** Friendly check; the database repeats it and is the one that decides. */
export function isMeetLink(v: string): boolean {
  return MEET.test(v);
}

export async function getMeetLink(debateId: string, db: Db = getSupabase()): Promise<string | null> {
  const { data, error } = await db.rpc('get_meet_link', { p_debate: debateId });
  if (error) throw error;
  return typeof data === 'string' && isMeetLink(data) ? data : null;
}

export async function saveMeetLink(
  debateId: string,
  link: string | null,
  db: Db = getSupabase(),
): Promise<'ok' | 'invalid' | 'refused' | 'closed' | 'error'> {
  const trimmed = link === null ? null : link.trim();
  if (trimmed !== null && !isMeetLink(trimmed)) return 'invalid';
  const { error } = await db.rpc('set_meet_link', { p_debate: debateId, p_link: trimmed });
  if (!error) return 'ok';
  if (error.code === '42501') return 'refused';
  if (error.code === '22023') return 'invalid';
  if (error.code === 'P0001') return 'closed';
  return 'error';
}
