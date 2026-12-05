// View: council comments on the author's own dossier, with undo for a council typo fix.
import { useState } from 'react';
import { extrasStrings as x } from './extrasStrings';

export interface AuthorNote {
  section: string;
  body: string;
  createdAt: string;
}

// The author's view of the council's notes. No reviewer is named; the server sends none.
export function AuthorFeedback({ feedback, onUndo }: { feedback: AuthorNote[]; onUndo: () => Promise<void> }) {
  const [status, setStatus] = useState<string | null>(null);
  const undo = async () => {
    try {
      await onUndo();
      setStatus(x.undoDone);
    } catch {
      setStatus(x.undoNothing);
    }
  };
  return (
    <section aria-label={x.feedbackTitle} className="space-y-2 rounded-card border border-border bg-surface p-4">
      <h2 className="text-base">{x.feedbackTitle}</h2>
      {feedback.length === 0 ? (
        <p>{x.feedbackNone}</p>
      ) : (
        <>
          <p>{x.feedbackIntro}</p>
          <ul className="space-y-1">
            {feedback.map((f) => (
              <li key={`${f.createdAt}-${f.section}-${f.body}`}>
                <strong>{f.section}: </strong>
                <span>{f.body}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      <button type="button" onClick={() => void undo()} className="min-h-11 rounded-full border border-border px-4 font-semibold">
        {x.undoEdit}
      </button>
      {status ? <p role="status">{status}</p> : null}
    </section>
  );
}
