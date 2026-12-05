// View: the Google Meet link. Only rostered people and the council ever receive the link.
import { useState } from 'react';
import { meetStrings as s } from './meet';

export interface MeetPanelProps {
  /** Null when there is no link or the viewer may not have it: the server decides, the page never guesses. */
  link: string | null;
  canEdit: boolean;
  message?: string | null;
  onSave: (link: string | null) => void;
}

export function MeetOpenButton({ link }: { link: string }) {
  return (
    <>
      <a href={link} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-full bg-brand px-6 font-semibold text-on-brand">
        {s.open}
        <span className="sr-only"> ({s.opensNewTab})</span>
      </a>
      <p role="note" className="w-full rounded-input border border-border bg-surface p-3">{s.banner}</p>
    </>
  );
}

export function MeetPanel({ link, canEdit, message, onSave }: MeetPanelProps) {
  const [value, setValue] = useState('');
  return (
    <section aria-labelledby="meet-h" className="space-y-3">
      <h2 id="meet-h">{s.title}</h2>
      {link ? (
        <>
          <p role="note" className="rounded-input border border-border bg-surface p-3">
            {s.banner}
          </p>
          <a
            href={link}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center rounded-full bg-brand px-6 font-semibold text-on-brand"
          >
            {s.open}
            <span className="sr-only"> ({s.opensNewTab})</span>
          </a>
        </>
      ) : (
        <p className="text-muted">{s.notYet}</p>
      )}
      {canEdit ? (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            onSave(value);
          }}
        >
          <label htmlFor="meet-link" className="block font-semibold">
            {s.label}
          </label>
          <input
            id="meet-link"
            type="url"
            inputMode="url"
            autoComplete="off"
            value={value}
            aria-describedby="meet-hint"
            onChange={(e) => setValue(e.target.value)}
            className="min-h-11 w-full rounded-input border border-border bg-surface px-3"
          />
          <p id="meet-hint" className="text-muted">
            {s.hint}
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="submit" className="min-h-11 rounded-full border border-border bg-surface px-4 font-semibold">
              {s.save}
            </button>
            {link ? (
              <button type="button" onClick={() => onSave(null)} className="min-h-11 rounded-full border border-border bg-surface px-4 font-semibold">
                {s.clear}
              </button>
            ) : null}
          </div>
        </form>
      ) : null}
      {message ? <p role="status">{message}</p> : null}
    </section>
  );
}
