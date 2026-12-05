// View: points of information and the open-floor queue in the debate room.
import type { PoiItem } from '../timer/poi';
import { roomStrings as s } from './strings';

export interface QueuePanelProps {
  queue: PoiItem[];
  myId: string | null;
  isSpeaker: boolean;
  isModerator: boolean;
  poiAllowed: boolean;
  message: string | null;
  onAsk: (kind: 'poi' | 'floor') => void;
  onAnswer: (id: string, action: 'accept' | 'decline' | 'offer' | 'withdraw') => void;
}

export function QueuePanel({ queue, myId, isSpeaker, isModerator, poiAllowed, message, onAsk, onAnswer }: QueuePanelProps) {
  const btn = 'min-h-11 rounded-full border border-border bg-surface px-4 font-semibold disabled:opacity-50';
  return (
    <section aria-labelledby="queue-h" className="space-y-3">
      <h2 id="queue-h" className="text-lg">{s.queueTitle}</h2>
      {isSpeaker ? (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={btn} aria-keyshortcuts="P" disabled={!poiAllowed} onClick={() => onAsk('poi')}>
            {s.poi.ask}
          </button>
          <button type="button" className={btn} onClick={() => onAsk('floor')}>{s.poi.askFloor}</button>
          <span className="text-muted">{s.poi.shortcutHint}</span>
        </div>
      ) : null}
      {message ? <p role="status">{message}</p> : null}
      {queue.length === 0 ? (
        <p className="text-muted">{s.poi.empty}</p>
      ) : (
        <ul className="space-y-2">
          {queue.map((q) => (
            <li key={q.id} className="space-y-2 rounded-input border border-border bg-surface p-3">
              <p>
                <span className="font-semibold">{q.kind === 'poi' ? 'POI' : s.poi.floorTitle}:</span> {q.from_name}
                <span className="text-muted"> · {q.status === 'offered' ? s.offered : s.waiting}</span>
              </p>
              <div className="flex flex-wrap gap-2">
                {q.kind === 'poi' && q.status === 'waiting' && isSpeaker && q.from_id !== myId ? (
                  <>
                    <button type="button" className={btn} onClick={() => onAnswer(q.id, 'accept')}>{s.poi.accept}<span className="sr-only"> {q.from_name}</span></button>
                    <button type="button" className={btn} onClick={() => onAnswer(q.id, 'decline')}>{s.poi.decline}<span className="sr-only"> {q.from_name}</span></button>
                  </>
                ) : null}
                {q.kind === 'floor' && q.status === 'waiting' && isModerator ? (
                  <button type="button" className={btn} onClick={() => onAnswer(q.id, 'offer')}>{s.poi.offer}<span className="sr-only"> {q.from_name}</span></button>
                ) : null}
                {q.status === 'offered' && isModerator ? (
                  <button type="button" className={btn} onClick={() => onAnswer(q.id, 'accept')}>{s.poi.taken}<span className="sr-only"> {q.from_name}</span></button>
                ) : null}
                {q.from_id === myId ? <button type="button" className={btn} onClick={() => onAnswer(q.id, 'withdraw')}>{s.poi.withdraw}</button> : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
