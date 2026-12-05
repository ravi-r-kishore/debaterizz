import { useEffect, useRef, useState } from 'react';
import { Markdown } from '../public/markdown';
import { StatusChip } from '../../components/ui';
import { ReviewCard } from './ReviewCard';
import { ExtrasPanel, type ReviewComment } from './ExtrasPanel';
import { ageChip, ageLabel, stepIndex, type Preview, type QueueRow } from './queue';
import { queueStrings as q } from './queueStrings';
import { reviewStrings as rs } from './strings';
import type { ReviewDecision, ReviewItemType } from './review';

export interface QueueViewProps {
  rows: QueueRow[];
  selectedId: string | null;
  preview: Preview | null;
  type: ReviewItemType | null;
  search: string;
  message: string | null;
  // First-login steps not done yet: look but do not decide.
  readOnly?: boolean;
  // Set after an approval: the item to take back, until the 2-minute window ends.
  undoItem: string | null;
  onFilter: (type: ReviewItemType | null, search: string) => void;
  onSelect: (id: string) => void;
  onClaim: (id: string) => void;
  onRelease: (id: string) => void;
  onDecide: (id: string, decision: ReviewDecision, reason: string) => void | Promise<void>;
  onUndo: (id: string) => void | Promise<void>;
  // Comment, Fix typos and "I'm not sure" (T-145). Left out in the old tests.
  extras?: {
    comments: ReviewComment[];
    onComment: (id: string, section: string, body: string) => void | Promise<void>;
    onFixTypos: (id: string, body: string) => void | Promise<void>;
    onEscalate: (id: string, note: string) => void | Promise<void>;
  };
}

const chipClass = {
  normal: 'bg-surface-2 text-text',
  amber: 'bg-warning text-on-amber',
  red: 'bg-danger text-on-solid',
} as const;

const TYPES = Object.keys(rs.typeLabels) as ReviewItemType[];

function isTyping(el: EventTarget | null): boolean {
  return el instanceof HTMLElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName);
}

export function QueueView(p: QueueViewProps) {
  const [helpOpen, setHelpOpen] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (helpOpen) closeRef.current?.focus();
  }, [helpOpen]);

  // J, K, A and R (COUNCIL-CONSOLE C-28). Ignored while typing or when a dialog is open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return;
      if (helpOpen) return;
      const cur = p;
      const idx = cur.rows.findIndex((r) => r.id === cur.selectedId);
      const key = e.key.toLowerCase();
      if (key === 'j' || key === 'k') {
        const next = cur.rows[stepIndex(idx, key === 'j' ? 1 : -1, cur.rows.length)];
        if (next) cur.onSelect(next.id);
      } else if (key === 'a' && idx >= 0) {
        const row = cur.rows[idx]!;
        if (!row.isOwn && !row.claimedByOther && !cur.readOnly)
          void cur.onDecide(row.id, 'approve', '');
      } else if (key === 'r' && idx >= 0) {
        e.preventDefault();
        document.querySelector<HTMLInputElement>('[data-reason-input]')?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const selected = p.rows.find((r) => r.id === p.selectedId) ?? null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1>{q.title}</h1>
        <button
          type="button"
          onClick={() => setHelpOpen(true)}
          className="min-h-11 rounded-full border border-border px-4"
        >
          {q.helpButton}
        </button>
      </div>

      {helpOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={q.helpTitle}
          className="rounded-card border border-border bg-surface p-4 shadow-modal"
        >
          <h2>{q.helpTitle}</h2>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            {q.helpRows.map(([k, text]) => (
              <div key={k} className="contents">
                <dt className="font-mono font-bold">{k}</dt>
                <dd>{text}</dd>
              </div>
            ))}
          </dl>
          <button
            type="button"
            ref={closeRef}
            onClick={() => setHelpOpen(false)}
            className="mt-3 min-h-11 rounded-full border border-border px-4"
          >
            {q.helpClose}
          </button>
        </div>
      ) : null}

      <div className="flex flex-wrap gap-3">
        <label className="block">
          <span className="block font-semibold">{q.typeLabel}</span>
          <select
            value={p.type ?? ''}
            onChange={(e) =>
              p.onFilter((e.target.value || null) as ReviewItemType | null, p.search)
            }
            className="min-h-11 rounded-input border border-border bg-surface px-3"
          >
            <option value="">{q.allTypes}</option>
            {TYPES.map((t) => (
              <option key={t} value={t}>
                {rs.typeLabels[t]}
              </option>
            ))}
          </select>
        </label>
        <label className="block flex-1">
          <span className="block font-semibold">{q.searchLabel}</span>
          <input
            type="search"
            value={p.search}
            maxLength={100}
            onChange={(e) => p.onFilter(p.type, e.target.value)}
            className="min-h-11 w-full rounded-input border border-border bg-surface px-3"
          />
        </label>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <section aria-label={q.listLabel}>
          <p className="text-sm text-muted">{q.oldestFirst}</p>
          {p.rows.length === 0 ? (
            <p>{q.empty}</p>
          ) : (
            <ul className="space-y-2">
              {p.rows.map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    aria-current={r.id === p.selectedId ? 'true' : undefined}
                    onClick={() => p.onSelect(r.id)}
                    className={`min-h-12 w-full rounded-input border p-3 text-left ${
                      r.id === p.selectedId ? 'border-brand' : 'border-border'
                    } bg-surface`}
                  >
                    <span className="block text-sm font-semibold text-muted">
                      {rs.typeLabels[r.type]}
                    </span>
                    <span className="block font-semibold">{r.title}</span>
                    <span
                      className={`mt-1 inline-block rounded-full px-2 py-0.5 text-sm ${chipClass[ageChip(r.ageHours)]}`}
                    >
                      {q.ageLabelFor(ageLabel(r.ageHours))}
                    </span>
                    <span className="mt-1 flex flex-wrap gap-2">
                      {r.claimedByMe ? <StatusChip status="pending" label={q.chipMine} /> : null}
                      {r.claimedByOther ? <StatusChip status="hidden" label={q.chipOther} /> : null}
                      {r.escalated ? <StatusChip status="changes" label={q.chipEscalated} /> : null}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-label={q.pick}>
          {!selected ? (
            <p>{q.pick}</p>
          ) : (
            <div className="space-y-3">
              {selected.claimedByMe ? (
                <p role="note">
                  {q.claimed}{' '}
                  <button
                    type="button"
                    onClick={() => p.onRelease(selected.id)}
                    className="min-h-11 underline"
                  >
                    {q.release}
                  </button>
                </p>
              ) : selected.claimedByOther ? (
                <p role="note">{q.claimedByOther}</p>
              ) : selected.escalated ? (
                <p role="note">{q.escalatedNote}</p>
              ) : selected.isOwn || p.readOnly ? null : (
                <button
                  type="button"
                  onClick={() => p.onClaim(selected.id)}
                  className="min-h-12 rounded-full border border-border px-4 font-semibold"
                >
                  {q.claim}
                </button>
              )}
              <ReviewCard
                key={selected.id}
                type={selected.type}
                title={selected.title}
                sentLabel={q.ageLabelFor(ageLabel(selected.ageHours))}
                isOwnItem={selected.isOwn || selected.claimedByOther || p.readOnly === true}
                cannedReasons={q.canned}
                preview={<PreviewBody preview={p.preview} />}
                onDecide={(d, reason) => p.onDecide(selected.id, d, reason)}
              />
              {p.extras ? (
                <ExtrasPanel
                  key={`x-${selected.id}`}
                  type={selected.type}
                  body={p.preview?.body ?? ''}
                  comments={p.extras.comments}
                  disabled={selected.isOwn || selected.claimedByOther || p.readOnly === true}
                  onComment={(s, b) => p.extras!.onComment(selected.id, s, b)}
                  onFixTypos={(b) => p.extras!.onFixTypos(selected.id, b)}
                  onEscalate={(n) => p.extras!.onEscalate(selected.id, n)}
                />
              ) : null}
              {/* Keyed by item so the ticks start empty for each new item (live check 2026-12-05). */}
              <section key={`c-${selected.id}`} aria-label={q.checklistTitle}>
                <h2 className="text-base">{q.checklistTitle}</h2>
                <ul className="space-y-1">
                  {q.checklists[selected.type].map((c) => (
                    <li key={c}>
                      <label className="flex min-h-11 items-center gap-2">
                        <input type="checkbox" className="h-5 w-5" />
                        {c}
                      </label>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          )}
        </section>
      </div>
      {p.message ? (
        // A toast that stays in view near the decision buttons, wherever the page is scrolled (UX review).
        <p
          role="status"
          className="fixed inset-x-4 bottom-24 z-30 mx-auto flex max-w-md items-center justify-between gap-3 rounded-input border border-brand bg-surface-2 p-3 shadow-modal lg:bottom-6"
        >
          {p.message}
          {p.undoItem ? (
            <button
              type="button"
              onClick={() => void p.onUndo(p.undoItem!)}
              className="min-h-11 shrink-0 font-semibold underline"
            >
              {q.undo}
            </button>
          ) : null}
        </p>
      ) : null}
    </div>
  );
}

function PreviewBody({ preview }: { preview: Preview | null }) {
  if (!preview) return null;
  return (
    <div className="space-y-2">
      {preview.body ? <Markdown source={preview.body} /> : null}
      {preview.link && /^https:\/\//i.test(preview.link) ? (
        <a href={preview.link} target="_blank" rel="noopener noreferrer">
          {q.openLink}
        </a>
      ) : null}
    </div>
  );
}
