// View: "paste a whole document", which splits pasted text into dossier sections for the student to check.
import { useState } from 'react';
import { cleanPastedHtml, splitByHeadings, type Chunk } from './paste';
import { SECTIONS, type SectionKey } from './model';
import { pasteStrings as t } from './pasteStrings';

export interface PasteDocumentProps {
  blocked: readonly string[];
  onAdd: (parts: { key: SectionKey; md: string }[]) => void;
  onClose: () => void;
}

type Choice = SectionKey | 'skip' | '';

/** "Paste a whole document": splits by headings, asks the student to check each part (PRD 5.3). */
export function PasteDocument({ blocked, onAdd, onClose }: PasteDocumentProps) {
  const [chunks, setChunks] = useState<Chunk[] | null>(null);
  const [choices, setChoices] = useState<Choice[]>([]);
  const [images, setImages] = useState(false);
  const [empty, setEmpty] = useState(false);

  function onPaste(e: React.ClipboardEvent<HTMLTextAreaElement>) {
    e.preventDefault();
    const html = e.clipboardData.getData('text/html');
    const text = e.clipboardData.getData('text/plain');
    // Plain text has no headings to use, so it comes in as one part.
    const clean = html ? cleanPastedHtml(html, blocked) : { md: text.trim(), imagesRemoved: false };
    const parts = splitByHeadings(clean.md);
    const list = parts.length ? parts : clean.md ? [{ heading: null, key: null, md: clean.md }] : [];
    setImages(clean.imagesRemoved);
    setEmpty(list.length === 0);
    setChunks(list);
    setChoices(list.map((c) => c.key ?? ''));
  }

  const ready = chunks?.some((_, i) => choices[i] && choices[i] !== 'skip') ?? false;
  function add() {
    if (!chunks) return;
    const out: { key: SectionKey; md: string }[] = [];
    chunks.forEach((c, i) => {
      const k = choices[i];
      if (k && k !== 'skip') out.push({ key: k, md: c.md });
    });
    onAdd(out);
  }

  return (
    <section aria-labelledby="paste-doc-title" className="space-y-3 rounded-md border border-border p-4">
      <h2 id="paste-doc-title">{t.pasteWhole}</h2>
      <p>{t.pasteWholeHelp}</p>
      <label htmlFor="paste-doc-box" className="block font-semibold">
        {t.pasteBoxLabel}
      </label>
      <textarea
        id="paste-doc-box"
        rows={4}
        value=""
        onChange={() => undefined}
        onPaste={onPaste}
        className="w-full rounded-md border border-border p-3"
      />
      {images ? <p role="status">{t.imagesRemoved}</p> : null}
      {empty ? <p role="status">{t.nothingFound}</p> : null}
      {chunks?.map((c, i) => (
        <fieldset key={i} className="space-y-2 rounded-md border border-border p-3">
          <legend className="font-semibold">{t.partHeading(c.heading)}</legend>
          <p className="whitespace-pre-line text-muted">{c.md.length > 400 ? `${c.md.slice(0, 400)}...` : c.md}</p>
          <label htmlFor={`paste-part-${i}`} className="block">
            {t.chooseSection}
          </label>
          <select
            id={`paste-part-${i}`}
            value={choices[i] ?? ''}
            onChange={(e) => setChoices(choices.map((v, j) => (j === i ? (e.target.value as Choice) : v)))}
            className="min-h-11 rounded-md border border-border px-3"
          >
            <option value="">Choose a section</option>
            {SECTIONS.filter((s) => s.key !== 'motion').map((s) => (
              <option key={s.key} value={s.key}>
                {s.title}
              </option>
            ))}
            <option value="skip">{t.skipPart}</option>
          </select>
        </fieldset>
      ))}
      {chunks ? <p className="text-muted">{t.appendNote}</p> : null}
      <div className="flex gap-3">
        <button
          type="button"
          disabled={!ready}
          onClick={add}
          className="min-h-11 rounded-md border border-border px-4 font-semibold"
        >
          {t.addParts}
        </button>
        <button type="button" onClick={onClose} className="min-h-11 rounded-md border border-border px-4">
          {t.close}
        </button>
      </div>
    </section>
  );
}
