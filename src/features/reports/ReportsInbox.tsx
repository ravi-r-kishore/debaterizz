import { useCallback, useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getSupabase } from '../../lib/supabase';
import { Button, Card, EmptyState } from '../../components/ui';
import { ErrorState } from '../shell/States';
import { reportStrings } from './reports';
import { inboxStrings as s } from './inboxStrings';

type Db = Pick<SupabaseClient, 'rpc'>;

export interface InboxRow {
  id: string;
  item_type: string;
  category: string;
  must_escalate: boolean;
  status: string;
  age_hours: number;
  item_text: string | null;
  reporter_name: string | null;
  created_at: string;
  escalated: boolean;
  note_count: number;
}
interface Note {
  id: number;
  note: string;
  created_at: string;
  is_mine: boolean;
}

const isOpen = (r: InboxRow) => r.status === 'open' || r.status === 'in_review';

/** Open and in-review reports first (UX review), then oldest first, whatever order the server used. */
export const oldestFirst = (rows: InboxRow[]) =>
  [...rows].sort(
    (a, b) =>
      Number(isOpen(b)) - Number(isOpen(a)) ||
      a.created_at.localeCompare(b.created_at) ||
      b.age_hours - a.age_hours,
  );

function Notes({ db, report, canAct, onAdded }: { db: Db; report: string; canAct: boolean; onAdded: () => void }) {
  const [notes, setNotes] = useState<Note[] | null>(null);
  const [text, setText] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let live = true;
    void (async () => {
      const { data } = await db.rpc('report_notes_for', { p_report: report });
      if (live) setNotes((data ?? []) as Note[]);
    })();
    return () => {
      live = false;
    };
  }, [db, report, version]);

  const add = async () => {
    const { error } = await db.rpc('report_note_add', { p_report: report, p_note: text.trim() });
    if (error) return setMsg(s.noteError);
    setText('');
    setMsg(s.noteSaved);
    setVersion((v) => v + 1);
    onAdded();
  };

  return (
    <div className="mt-3 space-y-2 border-t border-border pt-3">
      {notes === null ? null : notes.length === 0 ? (
        <p className="text-muted">{s.noNotes}</p>
      ) : (
        <ul className="space-y-1">
          {notes.map((n) => (
            <li key={n.id} className="rounded-input bg-surface-2 p-2">
              {n.note}
              <span className="block text-sm text-muted">{new Date(n.created_at).toLocaleDateString()}</span>
            </li>
          ))}
        </ul>
      )}
      {canAct ? (
        <div className="space-y-2">
          <p className="text-sm text-muted">{s.noteWarning}</p>
          <label htmlFor={`note-${report}`} className="block font-medium">
            {s.noteLabel}
          </label>
          <textarea
            id={`note-${report}`}
            value={text}
            maxLength={300}
            rows={2}
            onChange={(e) => setText(e.target.value)}
            className="w-full rounded-input border border-border bg-surface p-3 text-text"
          />
          <Button variant="secondary" disabled={text.trim().length === 0} onClick={() => void add()}>
            {s.addNote}
          </Button>
          {msg ? <p role="status">{msg}</p> : null}
        </div>
      ) : null}
    </div>
  );
}

/** showReporter is for the Operator and Deputy only. Council members are students and never see who reported. */
export function ReportsInbox({ db, canAct, showReporter = false }: { db?: Db; canAct: boolean; showReporter?: boolean }) {
  const client: Db = db ?? getSupabase();
  const [rows, setRows] = useState<InboxRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let live = true;
    void (async () => {
      const { data, error } = await client.rpc('reports_inbox', { p_status: null });
      if (!live) return;
      setFailed(Boolean(error));
      if (!error) setRows(oldestFirst((data ?? []) as InboxRow[]));
    })();
    return () => {
      live = false;
    };
  }, [client, version]);

  if (failed) return <ErrorState onRetry={reload} />;
  if (rows === null) return <p role="status">{s.loading}</p>;
  return (
    <div className="mx-auto max-w-reading space-y-4">
      <h1>{s.title}</h1>
      <p className="text-muted">{s.intro}</p>
      {rows.length === 0 ? <EmptyState body={s.empty} /> : null}
      <ul className="space-y-3">
        {rows.map((r) => (
          <li key={r.id}>
            <Card className="space-y-1">
              <p className="flex flex-wrap items-center gap-2 text-sm">
                <span className="rounded-full border border-border px-3 py-1 font-semibold">{s.status[r.status] ?? r.status}</span>
                <span>{s.types[r.item_type] ?? r.item_type}</span>
                <span>·</span>
                <span>{reportStrings.categories[r.category as keyof typeof reportStrings.categories] ?? r.category}</span>
              </p>
              <p className="text-lg">{r.item_text}</p>
              <p className="text-sm text-muted">
                <span>{isOpen(r) ? s.waiting(r.age_hours) : s.sent(r.age_hours)}</span>
                {showReporter && r.reporter_name ? ` · ${s.reportedBy(r.reporter_name)}` : ''}
                {r.note_count > 0 ? ` · ${s.notes(r.note_count)}` : ''}
              </p>
              {r.must_escalate ? <p className="font-semibold">{s.mustEscalate}</p> : null}
              {r.escalated ? <p className="font-semibold">{s.escalated}</p> : null}
              <Button
                variant="secondary"
                aria-expanded={openId === r.id}
                onClick={() => setOpenId(openId === r.id ? null : r.id)}
              >
                {openId === r.id ? s.hideNotes : s.showNotes}
              </Button>
              {openId === r.id ? <Notes db={client} report={r.id} canAct={canAct} onAdded={reload} /> : null}
            </Card>
          </li>
        ))}
      </ul>
    </div>
  );
}
