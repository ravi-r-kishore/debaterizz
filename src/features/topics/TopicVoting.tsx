import { useState } from 'react';
import { Button } from '../../components/ui';
import { agreePercent, type PollPhase, type PollSide, type PollSummary, type VoteInfo } from './voting';
import { voteStrings as s } from './votingStrings';

/** "Debate this next?" vote. One vote per student per topic; can be taken back. */
export function TopicVote({ info, onChange }: { info: VoteInfo; onChange: (on: boolean) => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const toggle = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await onChange(!info.mine);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section aria-labelledby="topic-vote" className="space-y-2 rounded-panel border border-border bg-surface p-3">
      <h2 id="topic-vote">{s.voteTitle}</h2>
      <p aria-live="polite">{s.votes(info.votes)}</p>
      <Button
        variant={info.mine ? 'secondary' : 'primary'}
        disabled={busy}
        aria-pressed={info.mine}
        onClick={() => void toggle()}
      >
        {info.mine ? s.withdraw : s.voteButton}
      </Button>
      {info.mine ? <p className="text-muted">{s.voted}</p> : null}
      {failed ? <p role="alert">{s.voteError}</p> : null}
    </section>
  );
}

function Phase({
  phase,
  label,
  counts,
  mine,
  locked,
  onVote,
}: {
  phase: PollPhase;
  label: string;
  counts: { prop: number; opp: number } | null;
  mine: PollSide | null;
  locked: boolean;
  onVote: (phase: PollPhase, side: PollSide) => void;
}) {
  const pct = agreePercent(counts);
  return (
    <div className="space-y-2">
      <h3>{label}</h3>
      {mine ? (
        <p>{s.yourAnswer(mine === 'prop' ? s.agree : s.disagree)}</p>
      ) : locked ? (
        <p className="text-muted">{s.needBefore}</p>
      ) : (
        <div className="flex gap-2" role="group" aria-label={label}>
          <Button variant="secondary" onClick={() => onVote(phase, 'prop')}>
            {s.agree}
          </Button>
          <Button variant="secondary" onClick={() => onVote(phase, 'opp')}>
            {s.disagree}
          </Button>
        </div>
      )}
      {pct === null ? (
        <p className="text-muted">{s.waitingForVotes}</p>
      ) : (
        <div>
          <div role="img" aria-label={s.agreePercent(pct)} className="h-3 overflow-hidden rounded-full bg-border">
            <div className="h-full bg-brand" style={{ width: `${pct}%` }} />
          </div>
          <p>{s.agreePercent(pct)}</p>
        </div>
      )}
    </div>
  );
}

/** Agree/Disagree poll, asked before and after. The "after" answer unlocks once "before" is in. */
export function TopicPoll({
  poll,
  onVote,
}: {
  poll: PollSummary;
  onVote: (phase: PollPhase, side: PollSide) => Promise<void>;
}) {
  const [failed, setFailed] = useState(false);
  const vote = (phase: PollPhase, side: PollSide) => {
    setFailed(false);
    onVote(phase, side).catch(() => setFailed(true));
  };
  return (
    <section aria-labelledby="topic-poll" className="space-y-3 rounded-panel border border-border bg-surface p-3">
      <h2 id="topic-poll">{s.pollTitle}</h2>
      <p>{s.pollQuestion}</p>
      <Phase phase="before" label={s.beforeLabel} counts={poll.before} mine={poll.myBefore} locked={false} onVote={vote} />
      <Phase
        phase="after"
        label={s.afterLabel}
        counts={poll.after}
        mine={poll.myAfter}
        locked={!poll.myBefore}
        onVote={vote}
      />
      {failed ? <p role="alert">{s.pollError}</p> : null}
    </section>
  );
}
