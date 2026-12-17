// Data side of judge scoring and audience ratings. Scores stay hidden until the result is published.
import type { SupabaseClient } from '@supabase/supabase-js';
import { getSupabase } from '../../lib/supabase';

type Db = Pick<SupabaseClient, 'rpc'>;
export type ScoreResult = 'ok' | 'not_allowed' | 'bad_input' | 'closed' | 'error';
export type Side = 'prop' | 'opp';

export const scoringStrings = {
  ballotTitle: 'Your ballot',
  ratingTitle: 'Rate the speakers',
  ratingHelp: 'Rate each speaker from 1 to 5. You can rate each speaker once. Ratings are anonymous and have no comments.',
  style: 'Style',
  content: 'Content',
  strategy: 'Strategy',
  arguments: 'Arguments',
  delivery: 'Delivery',
  persuasiveness: 'Persuasiveness',
  feedback: 'Written feedback',
  saveScores: 'Save scores',
  saveWinner: 'Save winner',
  sendRating: 'Send rating',
  winnerLegend: 'Which side won?',
  prop: 'Proposition',
  opp: 'Opposition',
  locked: 'The result is published, so your ballot is locked.',
  notEnoughRaters: 'Averages show after 3 people have rated.',
  rated: 'Thank you, your rating was sent.',
  marksLegend: 'Badges for this speaker',
  gaveReply: 'Gave the reply speech (Reply Ready badge)',
  standout: "Standout speech (Mentor's Nod badge)",
  marksHelp: 'Badges are given when the result is published.',
  results: {
    ok: 'Saved.',
    not_allowed: 'This is not available for your account.',
    bad_input: 'Please fill in every box, including written feedback.',
    closed: 'This is not possible right now. It may not have started, or you may have done it already.',
    error: 'Something went wrong. Please try again.',
  } satisfies Record<ScoreResult, string>,
} as const;

function mapError(code?: string): ScoreResult {
  if (code === '42501') return 'not_allowed';
  if (code === '22023') return 'bad_input';
  if (code === 'P0001') return 'closed';
  return 'error';
}

export async function submitScore(db: Db, debate: string, speaker: string, style: number, content: number, strategy: number, feedback: string): Promise<ScoreResult> {
  const fb = feedback.trim();
  if (!fb) return 'bad_input';
  const { error } = await db.rpc('judge_submit_score', { p_debate: debate, p_speaker: speaker, p_style: style, p_content: content, p_strategy: strategy, p_feedback: fb });
  return error ? mapError(error.code) : 'ok';
}

/** A judge's marks for one speaker. The badges follow when the result is published (migration 78). */
export async function markSpeech(db: Db, debate: string, speaker: string, gaveReply: boolean, standout: boolean): Promise<ScoreResult> {
  const { error } = await db.rpc('judge_mark_speech', { p_debate: debate, p_speaker: speaker, p_gave_reply: gaveReply, p_standout: standout });
  return error ? mapError(error.code) : 'ok';
}

export async function pickWinner(db: Db, debate: string, side: Side): Promise<ScoreResult> {
  const { error } = await db.rpc('judge_pick_winner', { p_debate: debate, p_side: side });
  return error ? mapError(error.code) : 'ok';
}

export async function submitRating(db: Db, debate: string, speaker: string, a: number, d: number, p: number): Promise<ScoreResult> {
  const { error } = await db.rpc('rate_speaker', { p_debate: debate, p_speaker: speaker, p_arguments: a, p_delivery: d, p_persuasiveness: p });
  return error ? mapError(error.code) : 'ok';
}

export interface Ballot {
  locked: boolean;
  winner: Side | null;
  scores: { speaker_id: string; style: number; content: number; strategy: number; feedback: string }[];
  marks?: { speaker_id: string; gave_reply: boolean; standout: boolean }[];
}

export interface RatingSummaryRow {
  speaker_id: string;
  raters: number;
  average: { arguments: number; delivery: number; persuasiveness: number } | null;
}

export async function loadBallot(debate: string): Promise<Ballot> {
  const { data, error } = await getSupabase().rpc('judge_my_ballot', { p_debate: debate });
  if (error) throw error;
  return data as Ballot;
}

export async function loadRatingSummary(debate: string): Promise<RatingSummaryRow[]> {
  const { data, error } = await getSupabase().rpc('speaker_rating_summary', { p_debate: debate });
  if (error) throw error;
  return (data ?? []) as RatingSummaryRow[];
}
