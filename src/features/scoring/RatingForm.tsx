// View: audience star ratings for each speaker. No free text.
import { useState } from 'react';
import { Button, Card } from '../../components/ui';
import { scoringStrings as s, type RatingSummaryRow, type ScoreResult, type Side } from './scoring';
import { Rating } from './Stars';

interface Speaker { user_id: string; display_name: string; side: Side | null; position: number | null }

interface Props {
  speakers: Speaker[];
  myId: string | null;
  summary: RatingSummaryRow[];
  onRate: (speaker: string, a: number, d: number, p: number) => Promise<ScoreResult>;
}

function Row({ sp, onRate, row }: { sp: Speaker; onRate: Props['onRate']; row?: RatingSummaryRow }) {
  const [a, setA] = useState(3);
  const [d, setD] = useState(3);
  const [p, setP] = useState(3);
  const [msg, setMsg] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const send = async () => {
    const r = await onRate(sp.user_id, a, d, p);
    if (r === 'ok') setDone(true);
    setMsg(r === 'ok' ? s.rated : s.results[r]);
  };
  return (
    <Card>
      <h3 className="text-lg font-semibold">{sp.display_name}</h3>
      {row?.average ? (
        <p>{`Arguments ${row.average.arguments}, delivery ${row.average.delivery}, persuasiveness ${row.average.persuasiveness}`}</p>
      ) : (
        <p className="text-sm">{s.notEnoughRaters}</p>
      )}
      {!done && (
        <>
          <Rating label={s.arguments} value={a} onChange={setA} />
          <Rating label={s.delivery} value={d} onChange={setD} />
          <Rating label={s.persuasiveness} value={p} onChange={setP} />
          <Button onClick={() => void send()}>{s.sendRating}</Button>
        </>
      )}
      {msg && <p role="status" className="text-sm">{msg}</p>}
    </Card>
  );
}

export function RatingForm({ speakers, myId, summary, onRate }: Props) {
  return (
    <section aria-labelledby="rate-h" className="space-y-4">
      <h2 id="rate-h" className="text-xl font-semibold">{s.ratingTitle}</h2>
      <p>{s.ratingHelp}</p>
      {speakers.filter((sp) => sp.user_id !== myId).map((sp) => (
        <Row key={sp.user_id} sp={sp} onRate={onRate} row={summary.find((r) => r.speaker_id === sp.user_id)} />
      ))}
    </section>
  );
}
