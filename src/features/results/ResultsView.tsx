// View: winner and recap of a debate.
import { Link } from 'react-router-dom';
import { Card } from '../../components/ui';
import { resultsStrings as s } from './strings';

export interface PublishedResult {
  winner_side: 'prop' | 'opp' | null;
  recap_md: string | null;
}

/** Shown only once the server returns a published result. The recap is plain text, never HTML. */
export function ResultsView({ result }: { result: PublishedResult | null }) {
  if (!result) return null;
  return (
    <Card role="region" aria-labelledby="result-title" className="space-y-2">
      <h2 id="result-title">{s.title}</h2>
      <p className="font-semibold">{result.winner_side ? s.winner(result.winner_side) : s.noWinner}</p>
      {result.recap_md ? <p className="whitespace-pre-line">{result.recap_md}</p> : null}
      <Link to="/me/feedback" className="inline-flex min-h-11 items-center font-semibold underline">
        {s.feedbackLink}
      </Link>
    </Card>
  );
}
