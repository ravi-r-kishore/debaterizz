// View: the Operator's list of mentor applications, with recommend and decide buttons.
import { useState } from 'react';
import type { PendingMentor } from './api';

const t = {
  title: 'Mentor applications',
  empty: 'No applications are waiting.',
  note: 'Note',
  recommend: 'Recommend',
  approve: 'Approve',
  decline: 'Decline',
  needNote: 'Add a note to decline.',
  failed: 'That did not work. Check you are signed in with the authenticator app.',
  recommended: 'Recommended by the council.',
};

type Recommend = (id: string, note: string) => Promise<boolean>;
type Decide = (id: string, d: 'approve' | 'decline', note: string) => Promise<boolean>;

function Item({ r, onRecommend, onDecide }: { r: PendingMentor; onRecommend: Recommend; onDecide: Decide }) {
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState('');
  const [done, setDone] = useState(false);
  const run = async (fn: () => Promise<boolean>) => {
    const ok = await fn();
    setDone(ok);
    setMsg(ok ? '' : t.failed);
  };
  if (done) return null;
  return (
    <li>
      <strong>{r.display_name}</strong>, {r.institution} ({r.email_domain})
      {r.recommended ? (
        <p>
          {t.recommended} {r.recommend_note}
        </p>
      ) : null}
      <label>
        {t.note}
        <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
      </label>
      {r.recommended ? (
        <button type="button" onClick={() => void run(() => onDecide(r.profile_id, 'approve', note))}>
          {t.approve}
        </button>
      ) : (
        <button type="button" onClick={() => void run(() => onRecommend(r.profile_id, note))}>
          {t.recommend}
        </button>
      )}
      <button
        type="button"
        onClick={() => (note.trim() ? void run(() => onDecide(r.profile_id, 'decline', note)) : setMsg(t.needNote))}
      >
        {t.decline}
      </button>
      {msg ? <p role="alert">{msg}</p> : null}
    </li>
  );
}

export function MentorQueue({ rows, onRecommend, onDecide }: { rows: PendingMentor[]; onRecommend: Recommend; onDecide: Decide }) {
  return (
    <section>
      <h1>{t.title}</h1>
      {rows.length === 0 ? (
        <p>{t.empty}</p>
      ) : (
        <ul>
          {rows.map((r) => (
            <Item key={r.profile_id} r={r} onRecommend={onRecommend} onDecide={onDecide} />
          ))}
        </ul>
      )}
    </section>
  );
}
