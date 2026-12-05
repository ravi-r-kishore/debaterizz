// View: the reviewer's extras on a queue item: section comments, fix typos and "I'm not sure".
import { useState } from 'react';
import { extrasStrings as x } from './extrasStrings';
import type { ReviewItemType } from './review';

export interface ReviewComment {
  id: number;
  section: string;
  body: string;
  isMine: boolean;
}

export interface ExtrasPanelProps {
  type: ReviewItemType;
  // The item's text, for "Fix typos" (dossiers only).
  body: string;
  comments: ReviewComment[];
  // Own item, held by someone else, or first-login steps not done: look but do not act.
  disabled: boolean;
  onComment: (section: string, body: string) => void | Promise<void>;
  onFixTypos: (body: string) => void | Promise<void>;
  onEscalate: (note: string) => void | Promise<void>;
}

const field = 'mt-1 w-full rounded-input border border-border bg-surface px-3 py-2';
const btn = 'min-h-11 rounded-full border border-border px-4 font-semibold disabled:opacity-50';

export function ExtrasPanel(p: ExtrasPanelProps) {
  const [section, setSection] = useState('');
  const [comment, setComment] = useState('');
  const [fixing, setFixing] = useState(false);
  const [fixed, setFixed] = useState(p.body);
  const [escalating, setEscalating] = useState(false);
  const [note, setNote] = useState('');
  const [status, setStatus] = useState<string | null>(null);
  const isDossier = p.type === 'dossier';

  // One place for "run it, then say how it went in kind words".
  const run = async (job: () => void | Promise<void>, ok: string, fail: string, done: () => void) => {
    try {
      await job();
      setStatus(ok);
      done();
    } catch {
      setStatus(fail);
    }
  };

  const sendComment = () => {
    if (!section.trim() || !comment.trim()) return setStatus(x.commentNeeded);
    void run(() => p.onComment(section.trim(), comment.trim()), x.commentSent, x.commentFailed, () => setComment(''));
  };
  const saveFix = () => {
    if (fixed === p.body) return setStatus(x.fixNeeded);
    void run(() => p.onFixTypos(fixed), x.fixSent, x.fixFailed, () => setFixing(false));
  };
  const sendEscalate = () => {
    if (!note.trim()) return setStatus(x.escalateNeeded);
    void run(() => p.onEscalate(note.trim()), x.escalateSent, x.escalateFailed, () => setEscalating(false));
  };

  return (
    <section aria-label={x.commentTitle} className="space-y-3 rounded-card border border-border bg-surface p-4">
      {isDossier ? (
        <div className="space-y-2">
          <h2 className="text-base">{x.commentTitle}</h2>
          {p.comments.length > 0 ? (
            <ul aria-label={x.commentsTitle} className="space-y-1">
              {p.comments.map((c) => (
                <li key={c.id}>
                  <strong>{c.section}: </strong>
                  <span>{c.body}</span>
                </li>
              ))}
            </ul>
          ) : null}
          <label className="block font-semibold">
            {x.commentSection}
            <input type="text" maxLength={80} value={section} onChange={(e) => setSection(e.target.value)} className={field} />
          </label>
          <label className="block font-semibold">
            {x.commentBody}
            <textarea maxLength={300} rows={2} value={comment} onChange={(e) => setComment(e.target.value)} className={field} />
          </label>
          <button type="button" disabled={p.disabled} onClick={sendComment} className={btn}>
            {x.commentSend}
          </button>
        </div>
      ) : null}

      {isDossier ? (
        fixing ? (
          <div className="space-y-2">
            <label className="block font-semibold">
              {x.fixLabel}
              <textarea rows={8} value={fixed} onChange={(e) => setFixed(e.target.value)} className={field} />
            </label>
            <p className="text-sm text-muted">{x.fixHint}</p>
            <button type="button" disabled={p.disabled} onClick={saveFix} className={btn}>
              {x.fixSave}
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={p.disabled}
            onClick={() => {
              setFixed(p.body);
              setFixing(true);
            }}
            className={btn}
          >
            {x.fixOpen}
          </button>
        )
      ) : null}

      {escalating ? (
        <div className="space-y-2">
          <label className="block font-semibold">
            {x.escalateLabel}
            <textarea maxLength={500} rows={2} value={note} onChange={(e) => setNote(e.target.value)} className={field} />
          </label>
          <button type="button" disabled={p.disabled} onClick={sendEscalate} className={btn}>
            {x.escalateSend}
          </button>
        </div>
      ) : (
        <button type="button" disabled={p.disabled} onClick={() => setEscalating(true)} className={btn}>
          {x.escalateOpen}
        </button>
      )}

      {status ? <p role="status">{status}</p> : null}
    </section>
  );
}
