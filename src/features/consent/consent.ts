// Data side of parent consent: the purposes, the safe default (everything optional off), and calls to
// save_consent and revoke_consent. The full flow is in docs/guide/CONSENT-FLOW.md.
import type { SupabaseClient } from '@supabase/supabase-js';
import { strings } from './strings';

export type ConsentPurpose = keyof typeof strings.purposes;
export type ConsentScope = Record<ConsentPurpose, boolean>;
export type ConsentResult = keyof typeof strings.results;

export const purposes = Object.keys(strings.purposes) as ConsentPurpose[];

/** Safe starting point: only the account switch is on, every optional purpose is off. */
export const defaultScope: ConsentScope = {
  account: true,
  chat: false,
  leaderboard: false,
  photo: false,
  email_reminders: false,
  council: false,
};

const known = new Set<string>(Object.keys(strings.results));

/** The server checks that the caller is this child's parent; the wording version is stored with the record. */
export async function saveConsent(
  db: Pick<SupabaseClient, 'rpc'>,
  childId: string,
  scope: ConsentScope,
): Promise<ConsentResult> {
  const { data, error } = await db.rpc('save_consent', {
    p_child: childId,
    p_version: strings.wordingVersion,
    p_scope: scope,
  });
  if (error || typeof data !== 'string' || !known.has(data)) return 'error';
  return data as ConsentResult;
}

export async function revokeConsent(db: Pick<SupabaseClient, 'rpc'>, childId: string): Promise<ConsentResult> {
  const { data, error } = await db.rpc('revoke_consent', { p_child: childId });
  return error || data !== 'ok' ? 'error' : 'ok';
}
