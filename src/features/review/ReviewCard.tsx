import { useId, useState, type ReactNode } from 'react';
import { reasonProblem, MAX_REASON, type ReviewDecision, type ReviewItemType } from './review';
import { reviewStrings as s } from './strings';

export type ReviewCardProps = {
  type: ReviewItemType;
  title: string;
  sentLabel: string;
  preview: ReactNode;
  // True when the signed-in reviewer wrote the item. The database refuses it too.
  isOwnItem?: boolean;
  cannedReasons?: readonly string[];
  onDecide: (decision: ReviewDecision, reason: string) => void | Promise<void>;
};

export function ReviewCard({ type, title, sentLabel, preview, isOwnItem = false, cannedReasons, onDecide }: ReviewCardProps) {
  const [reason, setReason] = useState('');
  const [problem, setProblem] = useState(false);
  const [busy, setBusy] = useState(false);
  const reasonId = useId();
  const hintId = useId();

  const decide = async (decision: ReviewDecision) => {
    if (reasonProblem(decision, reason) !== null) {
      setProblem(true);
      return;
    }
    setProblem(false);
    setBusy(true);
    try {
      await onDecide(decision, reason.trim());
    } finally {
      setBusy(false);
    }
  };

  const off = busy || isOwnItem;
  const big = 'min-h-12 flex-1 rounded-full px-4 font-semibold disabled:cursor-not-allowed disabled:opacity-40';
  return (
    <article aria-label={title} className="space-y-3 rounded-card border border-border bg-surface p-4 shadow-card">
      <header>
        <p className="text-sm font-semibold text-muted">{s.typeLabels[type]}</p>
        <h3 className="text-lg font-bold">{title}</h3>
        <p className="text-sm text-muted">{sentLabel}</p>
      </header>
      <div>{preview}</div>
      {isOwnItem ? <p role="note">{s.ownItem}</p> : null}
      <div>
        <label htmlFor={reasonId} className="block font-semibold">
          {s.reasonLabel}
        </label>
        {cannedReasons && cannedReasons.length > 0 ? (
          <select
            aria-label={s.cannedLabel}
            value=""
            disabled={isOwnItem}
            onChange={(e) => e.target.value && setReason(e.target.value)}
            className="mb-1 min-h-11 w-full rounded-input border border-border bg-surface px-3"
          >
            <option value="">{s.cannedNone}</option>
            {cannedReasons.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        ) : null}
        <input
          data-reason-input
          id={reasonId}
          type="text"
          value={reason}
          maxLength={MAX_REASON}
          disabled={isOwnItem}
          aria-describedby={hintId}
          aria-invalid={problem}
          onChange={(e) => setReason(e.target.value)}
          className="mt-1 min-h-11 w-full rounded-input border border-border bg-surface px-3"
        />
        <p id={hintId} className="text-sm text-muted">
          {problem ? s.reasonNeeded : s.reasonHint}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={off} onClick={() => decide('approve')} className={`${big} bg-brand text-on-brand`}>
          {s.approve}
        </button>
        <button
          type="button"
          disabled={off}
          onClick={() => decide('request_changes')}
          className={`${big} border border-border`}
        >
          {s.requestChanges}
        </button>
        <button type="button" disabled={off} onClick={() => decide('reject')} className={`${big} border border-danger text-brand-text`}>
          {s.reject}
        </button>
      </div>
    </article>
  );
}
