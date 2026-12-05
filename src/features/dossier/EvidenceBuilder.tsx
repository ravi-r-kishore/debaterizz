// View: the evidence list inside a dossier section.
import { useState } from 'react';
import {
  EVIDENCE_TYPES,
  MAX_SHOWS,
  MAX_TITLE,
  chipDomain,
  evidenceToMarkdown,
  parseEvidence,
  urlProblem,
  type EvidenceItem,
  type EvidenceType,
} from './evidence';
import { pasteStrings as t } from './pasteStrings';

export interface EvidenceBuilderProps {
  /** The section's Markdown. */
  value: string;
  onChange: (markdown: string) => void;
  blocked: readonly string[];
}

const TYPE_LABEL: Record<EvidenceType, string> = {
  news: t.typeNews,
  study: t.typeStudy,
  official: t.typeOfficial,
  other: t.typeOther,
};

/** Evidence list (PRD 5.3): title, https link, one line on what it shows, and a type. The portal never opens the link. */
export function EvidenceBuilder({ value, onChange, blocked }: EvidenceBuilderProps) {
  const { items, rest } = parseEvidence(value);
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [shows, setShows] = useState('');
  const [type, setType] = useState<EvidenceType>('news');
  const [tried, setTried] = useState(false);
  const problem = urlProblem(url, blocked);
  const titleMissing = title.trim() === '';

  const commit = (next: EvidenceItem[]) => {
    const list = evidenceToMarkdown(next);
    onChange([list, rest].filter(Boolean).join('\n'));
  };

  function add(e: React.FormEvent) {
    e.preventDefault();
    setTried(true);
    if (problem || titleMissing) return;
    commit([...items, { title, url: url.trim(), shows, type }]);
    setTitle('');
    setUrl('');
    setShows('');
    setTried(false);
  }

  const field = 'min-h-11 w-full rounded-md border border-border px-3';
  return (
    <div className="space-y-4">
      {items.length > 0 ? (
        <ul className="space-y-2" aria-label={t.listLabel}>
          {items.map((it, i) => (
            <li key={`${it.url}-${i}`} className="flex flex-wrap items-center gap-2 rounded-md border border-border p-3">
              <span className="font-semibold">{it.title}</span>
              <span className="rounded-full border border-border px-3 text-muted">{chipDomain(it.url)}</span>
              <span className="text-muted">{TYPE_LABEL[it.type]}</span>
              {it.shows ? <span className="w-full">{it.shows}</span> : null}
              <button
                type="button"
                className="min-h-11 rounded-md border border-border px-3"
                aria-label={`${t.remove} ${it.title}`}
                onClick={() => commit(items.filter((_, j) => j !== i))}
              >
                {t.remove}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {rest ? <p className="text-muted">{rest}</p> : null}

      <form onSubmit={add} className="space-y-3" noValidate>
        <div>
          <label htmlFor="ev-title" className="block font-semibold">
            {t.titleLabel}
          </label>
          <input id="ev-title" className={field} value={title} maxLength={MAX_TITLE} onChange={(e) => setTitle(e.target.value)}
            aria-invalid={tried && titleMissing} aria-describedby={tried && titleMissing ? 'ev-title-err' : undefined} />
          {tried && titleMissing ? (
            <p id="ev-title-err" role="alert" className="text-danger">{t.titleNeeded}</p>
          ) : null}
        </div>
        <div>
          <label htmlFor="ev-url" className="block font-semibold">
            {t.linkLabel}
          </label>
          <input id="ev-url" className={field} inputMode="url" autoComplete="off" value={url} onChange={(e) => setUrl(e.target.value)}
            aria-invalid={tried && problem !== null} aria-describedby={tried && problem ? 'ev-url-err' : 'ev-url-hint'} />
          <p id="ev-url-hint" className="text-muted">{t.linkHint}</p>
          {tried && problem ? (
            <p id="ev-url-err" role="alert" className="text-danger">{t.urlProblem[problem]}</p>
          ) : null}
        </div>
        <div>
          <label htmlFor="ev-shows" className="block font-semibold">
            {t.showsLabel}
          </label>
          <input id="ev-shows" className={field} value={shows} maxLength={MAX_SHOWS} onChange={(e) => setShows(e.target.value)} />
        </div>
        <div>
          <label htmlFor="ev-type" className="block font-semibold">
            {t.typeLabel}
          </label>
          <select id="ev-type" className={field} value={type} onChange={(e) => setType(e.target.value as EvidenceType)}>
            {EVIDENCE_TYPES.map((k) => (
              <option key={k} value={k}>
                {TYPE_LABEL[k]}
              </option>
            ))}
          </select>
        </div>
        <button type="submit" className="min-h-11 rounded-md border border-border px-4 font-semibold">
          {t.add}
        </button>
      </form>
    </div>
  );
}
