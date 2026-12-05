// Data side of debate sign-up and roster changes. The database decides who may apply or assign.
import type { SupabaseClient } from '@supabase/supabase-js';

type Db = Pick<SupabaseClient, 'rpc'>;

export type ApplyKind = 'speaker' | 'watcher' | 'judge';
export type RosterRole = 'speaker' | 'moderator' | 'judge';
export type Side = 'prop' | 'opp';

export const rosterStrings = {
  results: {
    ok: 'Saved.',
    not_allowed: 'This is not available for your account.',
    bad_input: 'Please check your choices and try again.',
    closed: 'This is not possible for this debate right now. It may be closed, full, or you may already have a place.',
    error: 'Something went wrong. Please try again.',
  },
  kinds: { speaker: 'Speaker', watcher: 'Watcher', judge: 'Judge' },
  roles: { speaker: 'Speaker', moderator: 'Moderator', judge: 'Judge' },
  sides: { prop: 'Proposition', opp: 'Opposition' },
} as const;

export type RosterResult = keyof typeof rosterStrings.results;

function mapError(code: string | undefined): RosterResult {
  if (code === '42501') return 'not_allowed';
  if (code === '22023') return 'bad_input';
  if (code === 'P0001') return 'closed';
  return 'error';
}

/** Seat label such as "Prop 2" or "Opp 1". */
export function seatLabel(side: Side, position: number): string {
  return `${side === 'prop' ? 'Prop' : 'Opp'} ${position}`;
}

export async function applyToDebate(db: Db, debateId: string, kind: ApplyKind, side: Side | null): Promise<RosterResult> {
  if (kind !== 'speaker' && side) return 'bad_input';
  const { error } = await db.rpc('apply_to_debate', { p_debate: debateId, p_kind: kind, p_side: side });
  return error ? mapError(error.code) : 'ok';
}

export async function withdrawSignup(db: Db, debateId: string): Promise<RosterResult> {
  const { error } = await db.rpc('withdraw_signup', { p_debate: debateId });
  return error ? mapError(error.code) : 'ok';
}

export async function assignRole(
  db: Db,
  debateId: string,
  userId: string,
  role: RosterRole,
  seat: { side: Side; position: number } | null,
): Promise<RosterResult> {
  if (role === 'speaker' && !seat) return 'bad_input';
  const { error } = await db.rpc('assign_role', {
    p_debate: debateId,
    p_user: userId,
    p_role: role,
    p_side: role === 'speaker' ? seat?.side : null,
    p_position: role === 'speaker' ? seat?.position : null,
  });
  return error ? mapError(error.code) : 'ok';
}

export async function unassignRole(db: Db, debateId: string, userId: string): Promise<RosterResult> {
  const { error } = await db.rpc('unassign_role', { p_debate: debateId, p_user: userId });
  return error ? mapError(error.code) : 'ok';
}
