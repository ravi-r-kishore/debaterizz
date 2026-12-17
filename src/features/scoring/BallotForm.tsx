// View: the judge's ballot (style, content, strategy per speaker, written feedback, winning side).
import { useState, type ReactNode } from 'react';
import { Button, Card } from '../../components/ui';
import { scoringStrings as s, type Ballot, type ScoreResult, type Side } from './scoring';
import { Rating } from './Stars';

interface Speaker { user_id: string; display_name: string; side: Side | null; position: number | null }
interface Props {
  speakers: Speaker[];
  locked: boolean;
  existing: Ballot | null;
  onScore: (speaker: string, style: number, content: number, strategy: number, feedback: string) => Promise<ScoreResult>;
  onPick: (side: Side) => Promise<ScoreResult>;
  onMark?: (speaker: string, gaveReply: boolean, standout: boolean) => Promise<ScoreResult>;
}

type Mark = NonNullable<Ballot['marks']>[number];

/** Two ticks per speaker that turn into badges when the result is published. Saved on change. */
function SpeechMarks({ sp, existing, locked, onMark }: { sp: Speaker; existing?: Mark; locked: boolean; onMark: NonNullable<Props['onMark']> }) {
  const [reply, setReply] = useState(existing?.gave_reply ?? false);
  const [standout, setStandout] = useState(existing?.standout ?? false);
  const [msg, setMsg] = useState<string | null>(null);
  const save = async (r: boolean, st: boolean) => {
    setReply(r);
    setStandout(st);
    setMsg(s.results[await onMark(sp.user_id, r, st)]);
  };
  return (
    <fieldset className="mt-2 space-y-1" disabled={locked}>
      <legend className="text-sm font-medium">{s.marksLegend}</legend>
      <label className="flex min-h-11 items-center gap-2">
        <input type="checkbox" className="size-5" disabled={locked} checked={reply} onChange={(e) => void save(e.target.checked, standout)} />
        {s.gaveReply}
      </label>
      <label className="flex min-h-11 items-center gap-2">
        <input type="checkbox" className="size-5" disabled={locked} checked={standout} onChange={(e) => void save(reply, e.target.checked)} />
        {s.standout}
      </label>
      <p className="text-sm text-muted">{s.marksHelp}</p>
      {msg && <p role="status" className="text-sm">{msg}</p>}
    </fieldset>
  );
}

function SpeakerBallot({ sp, existing, locked, onScore, children }: { sp: Speaker; existing?: Ballot['scores'][number]; locked: boolean; onScore: Props['onScore']; children?: ReactNode }) {
  const [style, setStyle] = useState(existing?.style ?? 3);
  const [content, setContent] = useState(existing?.content ?? 3);
  const [strategy, setStrategy] = useState(existing?.strategy ?? 3);
  const [fb, setFb] = useState(existing?.feedback ?? '');
  const [msg, setMsg] = useState<string | null>(null);
  const id = `fb-${sp.user_id}`;
  const save = async () => {
    if (!fb.trim()) {
      setMsg(s.results.bad_input);
      return;
    }
    setMsg(s.results[await onScore(sp.user_id, style, content, strategy, fb)]);
  };
  return (
    <Card>
      <h3 className="text-lg font-semibold">{sp.display_name}</h3>
      <Rating label={s.style} value={style} onChange={setStyle} disabled={locked} />
      <Rating label={s.content} value={content} onChange={setContent} disabled={locked} />
      <Rating label={s.strategy} value={strategy} onChange={setStrategy} disabled={locked} />
      <label htmlFor={id} className="mt-2 block text-sm font-medium">{s.feedback}</label>
      <textarea id={id} className="w-full rounded-md border border-border p-2" rows={3} maxLength={2000} value={fb} onChange={(e) => setFb(e.target.value)} disabled={locked} />
      {!locked && <Button onClick={() => void save()}>{s.saveScores}</Button>}
      {msg && <p role="status" className="text-sm">{msg}</p>}
      {children}
    </Card>
  );
}

export function BallotForm({ speakers, locked, existing, onScore, onPick, onMark }: Props) {
  const [winner, setWinner] = useState<Side | null>(existing?.winner ?? null);
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <section aria-labelledby="ballot-h" className="space-y-4">
      <h2 id="ballot-h" className="text-xl font-semibold">{s.ballotTitle}</h2>
      {locked && <p role="status">{s.locked}</p>}
      {speakers.map((sp) => (
        <SpeakerBallot key={sp.user_id} sp={sp} locked={locked} onScore={onScore} existing={existing?.scores.find((x) => x.speaker_id === sp.user_id)}>
          {onMark ? (
            <SpeechMarks sp={sp} locked={locked} onMark={onMark} existing={existing?.marks?.find((x) => x.speaker_id === sp.user_id)} />
          ) : null}
        </SpeakerBallot>
      ))}
      <fieldset className="space-y-2" disabled={locked}>
        <legend className="font-medium">{s.winnerLegend}</legend>
        {(['prop', 'opp'] as const).map((side) => (
          <label key={side} className="mr-4 inline-flex min-h-[44px] items-center gap-2">
            <input type="radio" name="winner" checked={winner === side} onChange={() => setWinner(side)} />
            {s[side]}
          </label>
        ))}
        {!locked && (
          <Button disabled={!winner} onClick={() => winner && void onPick(winner).then((r) => setMsg(s.results[r]))}>{s.saveWinner}</Button>
        )}
        {msg && <p role="status" className="text-sm">{msg}</p>}
      </fieldset>
    </section>
  );
}
