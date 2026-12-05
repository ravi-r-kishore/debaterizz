// The Report button shown on every user-written item. Sends submit_report; the server does the rest.
import { useId, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { Check, Flag } from 'lucide-react';
import { Button, Dialog } from '../../components/ui';
import { getSupabase } from '../../lib/supabase';
import {
  everydayCategories,
  reportStrings as s,
  seriousCategories,
  submitReport,
  type ReportCategory,
  type ReportItemType,
} from './reports';

type Db = Pick<SupabaseClient, 'rpc'>;

// Items this person reported since the page loaded, so the button stays in its "Reported" state.
const reported = new Set<string>();
export const resetReportedForTests = () => reported.clear();

function Group({
  label,
  options,
  value,
  onPick,
  name,
}: {
  label: string;
  options: ReportCategory[];
  value: ReportCategory | null;
  onPick: (c: ReportCategory) => void;
  name: string;
}) {
  return (
    <div role="group" aria-label={label} className="space-y-1">
      <p className="font-semibold">{label}</p>
      {options.map((c) => (
        <label key={c} className="flex min-h-11 items-center gap-3">
          <input type="radio" name={name} checked={value === c} onChange={() => onPick(c)} className="h-5 w-5" />
          <span>{s.categories[c]}</span>
        </label>
      ))}
    </div>
  );
}

/** The Report button for any user-written item. The server decides everything; this only asks and tells. */
export function ReportButton({
  type,
  id,
  label = s.button,
  db,
}: {
  type: ReportItemType;
  id: string;
  label?: string;
  db?: Db;
}) {
  const key = `${type}:${id}`;
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(reported.has(key));
  const [category, setCategory] = useState<ReportCategory | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const noteId = useId();
  const group = useId();

  if (done) {
    return (
      <span className="inline-flex flex-wrap items-center gap-2">
        <Button variant="secondary" disabled className="text-sm">
          <Check aria-hidden="true" size={16} />
          {s.reportedButton}
        </Button>
        {message ? (
          <span role="status" className="text-sm text-muted">
            {message}
          </span>
        ) : null}
      </span>
    );
  }

  const send = async () => {
    if (!category) return;
    setBusy(true);
    const result = await submitReport(db ?? getSupabase(), type, id, category, note);
    setBusy(false);
    setMessage(s.results[result]);
    if (result === 'ok' || result === 'already') {
      reported.add(key);
      // The dialog closes; the thank-you shows beside the button, which now says Reported.
      setOpen(false);
      setDone(true);
    }
  };

  return (
    <>
      <Dialog
        title={s.title}
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) setMessage(null);
        }}
        trigger={
          <Button variant="secondary" className="text-sm" aria-label={label}>
            <Flag aria-hidden="true" size={16} />
            {s.button}
          </Button>
        }
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
        >
          <Group label={s.normalGroup} options={everydayCategories} value={category} onPick={setCategory} name={`${group}-a`} />
          <Group label={s.seriousGroup} options={seriousCategories} value={category} onPick={setCategory} name={`${group}-a`} />
          <div className="space-y-1">
            <label htmlFor={noteId} className="block font-medium">
              {s.noteLabel}
            </label>
            <textarea
              id={noteId}
              value={note}
              maxLength={500}
              rows={3}
              onChange={(e) => setNote(e.target.value)}
              className="w-full rounded-input border border-border bg-surface p-3 text-text"
            />
          </div>
          {message ? (
            <p role="status" className="rounded-input border border-border bg-surface-2 p-3">
              {message}
            </p>
          ) : null}
          <div className="flex justify-end gap-3">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
              {s.cancel}
            </Button>
            <Button type="submit" loading={busy} disabled={!category}>
              {s.send}
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
