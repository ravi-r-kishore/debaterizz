// Shows the ballot to judges and the rating form to other people on the roster.
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getSupabase } from '../../lib/supabase';
import type { RosterEntry } from '../debates/list';
import { BallotForm } from './BallotForm';
import { RatingForm } from './RatingForm';
import { loadBallot, loadRatingSummary, markSpeech, pickWinner, submitRating, submitScore } from './scoring';

/** Ballot for judges, rating for everyone else on the roster. The server decides who may do what. */
export function ScoringPanel({ debateId, roster, myId }: { debateId: string; roster: RosterEntry[]; myId: string | null }) {
  const qc = useQueryClient();
  const mine = roster.find((r) => r.user_id === myId);
  const isJudge = mine?.role === 'judge';
  const speakers = roster.filter((r) => r.role === 'speaker');
  const ballot = useQuery({ queryKey: ['ballot', debateId], queryFn: () => loadBallot(debateId), enabled: isJudge, retry: false });
  const summary = useQuery({ queryKey: ['ratings', debateId], queryFn: () => loadRatingSummary(debateId), enabled: !!mine && !isJudge, retry: false });
  if (!mine || speakers.length === 0) return null;
  if (isJudge) {
    if (!ballot.isSuccess) return null;
    return (
      <BallotForm
        speakers={speakers}
        locked={ballot.data.locked}
        existing={ballot.data}
        onScore={(sp, a, b, c, fb) => submitScore(getSupabase(), debateId, sp, a, b, c, fb)}
        onPick={(side) => pickWinner(getSupabase(), debateId, side)}
        onMark={(sp, reply, standout) => markSpeech(getSupabase(), debateId, sp, reply, standout)}
      />
    );
  }
  return (
    <RatingForm
      speakers={speakers}
      myId={myId}
      summary={summary.data ?? []}
      onRate={async (sp, a, d, p) => {
        const r = await submitRating(getSupabase(), debateId, sp, a, d, p);
        await qc.invalidateQueries({ queryKey: ['ratings', debateId] });
        return r;
      }}
    />
  );
}
