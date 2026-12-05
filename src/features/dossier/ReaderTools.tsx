// View: print and report tools under a published dossier.
import { useState } from 'react';
import { linksIn } from './library';
import { libraryStrings as s } from './libraryStrings';

export interface ReaderToolsProps {
  body: string;
  onReport: (url: string) => Promise<void>;
}

/** Print or Save as PDF (the browser's own print box), plus a report button for each link. */
export function ReaderTools({ body, onReport }: ReaderToolsProps) {
  const links = linksIn(body);
  const [note, setNote] = useState('');

  async function report(url: string) {
    try {
      await onReport(url);
      setNote(s.reported);
    } catch {
      setNote(s.reportFailed);
    }
  }

  return (
    <div className="no-print space-y-4">
      <div>
        <button
          type="button"
          onClick={() => window.print()}
          className="min-h-11 rounded-full border border-border px-4 font-semibold"
        >
          {s.print}
        </button>
        <p className="text-muted">{s.printHint}</p>
      </div>
      {links.length > 0 ? (
        <section aria-labelledby="dossier-links-h">
          <h2 id="dossier-links-h" className="text-lg font-bold">
            {s.linksTitle}
          </h2>
          <ul className="space-y-2">
            {links.map((u) => (
              <li key={u} className="flex flex-wrap items-center gap-2">
                <span className="break-all">{u}</span>
                <button
                  type="button"
                  aria-label={s.reportLinkFor(u)}
                  onClick={() => void report(u)}
                  className="min-h-11 rounded-full border border-border px-3"
                >
                  {s.reportLink}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <p role="status" aria-live="polite">
        {note}
      </p>
    </div>
  );
}
