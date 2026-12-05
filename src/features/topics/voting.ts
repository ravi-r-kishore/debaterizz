// Data side of topic voting (which topic to debate next) and the per-topic Agree/Disagree poll.
import { getSupabase } from '../../lib/supabase';

export type PollPhase = 'before' | 'after';
export type PollSide = 'prop' | 'opp';
export interface PollSummary {
  before: { prop: number; opp: number } | null;
  after: { prop: number; opp: number } | null;
  myBefore: PollSide | null;
  myAfter: PollSide | null;
}
export interface VoteInfo {
  votes: number;
  mine: boolean;
}

/** Percent of "agree" out of the two counts. Returns null when there are no votes. */
export function agreePercent(c: { prop: number; opp: number } | null): number | null {
  if (!c || c.prop + c.opp === 0) return null;
  return Math.round((c.prop / (c.prop + c.opp)) * 100);
}

export async function loadVoteInfo(motionId: string): Promise<VoteInfo> {
  const sb = getSupabase();
  const [counts, mine] = await Promise.all([
    sb.rpc('topic_vote_counts'),
    sb.from('topic_votes').select('motion_id').eq('motion_id', motionId).maybeSingle(),
  ]);
  if (counts.error) throw counts.error;
  if (mine.error) throw mine.error;
  const row = ((counts.data ?? []) as { motion_id: string; votes: number }[]).find((r) => r.motion_id === motionId);
  return { votes: Number(row?.votes ?? 0), mine: !!mine.data };
}

export async function setTopicVote(motionId: string, on: boolean): Promise<void> {
  const { error } = await getSupabase().rpc(on ? 'cast_topic_vote' : 'withdraw_topic_vote', { p_motion: motionId });
  if (error) throw error;
}

export async function loadPoll(motionId: string): Promise<PollSummary> {
  const { data, error } = await getSupabase().rpc('topic_poll_summary', { p_motion: motionId });
  if (error) throw error;
  const r = (Array.isArray(data) ? data[0] : data) as Record<string, number | string | null> | undefined;
  const pair = (p: number | string | null | undefined, o: number | string | null | undefined) =>
    p == null || o == null ? null : { prop: Number(p), opp: Number(o) };
  return {
    before: pair(r?.before_prop, r?.before_opp),
    after: pair(r?.after_prop, r?.after_opp),
    myBefore: (r?.my_before as PollSide | null) ?? null,
    myAfter: (r?.my_after as PollSide | null) ?? null,
  };
}

export async function castPoll(motionId: string, phase: PollPhase, vote: PollSide): Promise<void> {
  const { error } = await getSupabase().rpc('cast_topic_poll', { p_motion: motionId, p_phase: phase, p_vote: vote });
  if (error) throw error;
}
