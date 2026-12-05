// View: the dossier editor with its sections, evidence and helpers. Saving is handled by useAutosave.
import { useState } from 'react';
import { RichTextBox } from './RichTextBox';
import { EvidenceBuilder } from './EvidenceBuilder';
import { PasteDocument } from './PasteDocument';
import { pasteStrings } from './pasteStrings';
import { editorStrings as s } from './editorStrings';
import {
  MAX_LINKS,
  MAX_WORDS,
  SECTIONS,
  bodyProblems,
  countLinks,
  countWords,
  toMarkdown,
  type DossierSections,
  type SectionKey,
} from './model';
import { guideFor, type Level } from './template';

export type Side = 'proposition' | 'opposition' | 'both';

export interface DossierDraft {
  motion: string;
  side: Side;
  level: Level;
  sections: DossierSections;
}

export interface DossierEditorProps {
  value: DossierDraft;
  onChange: (next: DossierDraft) => void;
  /** Blocked website names from the council's list (the database checks them too). */
  blocked?: readonly string[];
}

const PROBLEM_TEXT = {
  too_many_words: s.tooManyWords,
  too_many_links: s.tooManyLinks,
  bad_link: s.badLink,
  too_long: s.tooLong,
} as const;

/**
 * Guided dossier editor (PRD 5.3). One step at a time on a phone; on a wide screen every section
 * shows on one page with the outline on the left. The parent owns the draft (saving is T-042b).
 */
export function DossierEditor({ value, onChange, blocked = [] }: DossierEditorProps) {
  const [step, setStep] = useState(0);
  const [pasting, setPasting] = useState(false);
  // Bumped after a whole-document paste so every box reloads the new text.
  const [loadKey, setLoadKey] = useState(0);

  function addParts(parts: { key: SectionKey; md: string }[]) {
    const sections = { ...value.sections };
    for (const p of parts) sections[p.key] = [sections[p.key].trim(), p.md].filter(Boolean).join('\n\n');
    onChange({ ...value, sections });
    setLoadKey((k) => k + 1);
    setPasting(false);
  }
  const [open, setOpen] = useState<SectionKey | null>(null);
  const body = toMarkdown(value.sections);
  const words = countWords(body);
  const links = countLinks(body);
  const problems = bodyProblems(body);
  const started = SECTIONS.filter((sec) =>
    sec.key === 'motion' ? value.motion.trim() !== '' : value.sections[sec.key].trim() !== '',
  ).length;
  const pct = Math.round((started / SECTIONS.length) * 100);

  const setSection = (key: SectionKey, text: string) =>
    onChange({ ...value, sections: { ...value.sections, [key]: text } });

  return (
    <div className="grid gap-6 md:grid-cols-[14rem_1fr]">
      <nav aria-label={s.outlineLabel} className="hidden md:block">
        <ol className="space-y-1">
          {SECTIONS.map((sec, i) => (
            <li key={sec.key}>
              <a
                href={`#dossier-${sec.key}`}
                aria-current={i === step ? 'step' : undefined}
                onClick={() => setStep(i)}
                className="block min-h-11 rounded-md px-3 py-2 hover:underline"
              >
                {sec.title}
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <div className="space-y-6">
        <div>
          <p className="font-semibold">{s.stepOf(step + 1, SECTIONS.length)}</p>
          <div
            role="progressbar"
            aria-label={s.progressLabel}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pct}
            aria-valuetext={s.progressText(started, SECTIONS.length)}
            className="h-3 w-full overflow-hidden rounded-full bg-surface-2"
          >
            <div className="h-full bg-primary" style={{ width: `${pct}%` }} />
          </div>
          <p className="text-muted">
            {s.progressText(started, SECTIONS.length)}. {s.wordsTotal(words, MAX_WORDS)}.{' '}
            {s.linksTotal(links, MAX_LINKS)}.
          </p>
        </div>

        <div>
          <button
            type="button"
            aria-expanded={pasting}
            onClick={() => setPasting(!pasting)}
            className="min-h-11 rounded-md border border-border px-3 font-semibold"
          >
            {pasteStrings.pasteWhole}
          </button>
        </div>
        {pasting ? <PasteDocument blocked={blocked} onAdd={addParts} onClose={() => setPasting(false)} /> : null}

        {problems.length > 0 ? (
          <ul role="alert" className="list-disc pl-6 text-danger">
            {problems.map((p) => (
              <li key={p}>{PROBLEM_TEXT[p]}</li>
            ))}
          </ul>
        ) : null}

        {SECTIONS.map((sec, i) => {
          const g = guideFor(value.level, sec.key);
          const hintId = `dossier-${sec.key}-hint`;
          return (
            <section
              key={sec.key}
              id={`dossier-${sec.key}`}
              aria-labelledby={`dossier-${sec.key}-title`}
              className={`${i === step ? 'block' : 'hidden'} space-y-3 md:block`}
            >
              <h2 id={`dossier-${sec.key}-title`}>{sec.title}</h2>
              <p id={hintId}>{g.prompt}</p>
              {g.starter ? (
                <p className="text-muted">
                  {s.starterLabel} <em>{g.starter}</em>
                </p>
              ) : null}
              {sec.key === 'motion' ? (
                <MotionFields value={value} onChange={onChange} hintId={hintId} />
              ) : (
                <>
                  {sec.key === 'evidence' ? (
                    <EvidenceBuilder
                      value={value.sections.evidence}
                      onChange={(t) => setSection('evidence', t)}
                      blocked={blocked}
                    />
                  ) : (
                    <RichTextBox
                      key={`${sec.key}-${loadKey}`}
                      id={`dossier-${sec.key}-box`}
                      label={sec.title}
                      describedBy={hintId}
                      initial={value.sections[sec.key]}
                      onChange={(t) => setSection(sec.key, t)}
                      blocked={blocked}
                    />
                  )}
                  {sec.key === 'case_for' || sec.key === 'case_against' ? (
                    <p className="text-muted">{s.wordGuide}</p>
                  ) : null}
                </>
              )}
              <button
                type="button"
                aria-expanded={open === sec.key}
                aria-controls={`dossier-${sec.key}-example`}
                onClick={() => setOpen(open === sec.key ? null : sec.key)}
                className="min-h-11 rounded-md border border-border px-3 font-semibold"
              >
                {open === sec.key ? s.hideExample : s.seeExample}
              </button>
              {open === sec.key ? (
                <p id={`dossier-${sec.key}-example`} className="rounded-md border border-border p-3">
                  <strong>{s.exampleLabel}: </strong>
                  {g.example.replace(/\*\*/g, '')}
                </p>
              ) : null}
            </section>
          );
        })}

        <div className="flex gap-3 md:hidden">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep(step - 1)}
            className="min-h-11 rounded-md border border-border px-4 font-semibold"
          >
            {s.back}
          </button>
          <button
            type="button"
            disabled={step === SECTIONS.length - 1}
            onClick={() => setStep(step + 1)}
            className="min-h-11 rounded-md border border-border px-4 font-semibold"
          >
            {s.next}
          </button>
        </div>
      </div>
    </div>
  );
}

function MotionFields({
  value,
  onChange,
  hintId,
}: {
  value: DossierDraft;
  onChange: (next: DossierDraft) => void;
  hintId: string;
}) {
  const field = 'min-h-11 w-full rounded-md border border-border px-3';
  return (
    <div className="space-y-3">
      <div>
        <label htmlFor="dossier-motion-text" className="block font-semibold">
          {s.motionLabel}
        </label>
        <input
          id="dossier-motion-text"
          type="text"
          value={value.motion}
          aria-describedby={hintId}
          onChange={(e) => onChange({ ...value, motion: e.target.value })}
          className={field}
        />
      </div>
      <div>
        <label htmlFor="dossier-side" className="block font-semibold">
          {s.sideLabel}
        </label>
        <select
          id="dossier-side"
          value={value.side}
          onChange={(e) => onChange({ ...value, side: e.target.value as Side })}
          className={field}
        >
          <option value="proposition">{s.sideProp}</option>
          <option value="opposition">{s.sideOpp}</option>
          <option value="both">{s.sideBoth}</option>
        </select>
      </div>
      <div>
        <label htmlFor="dossier-level" className="block font-semibold">
          {s.levelLabel}
        </label>
        <select
          id="dossier-level"
          value={value.level}
          onChange={(e) => onChange({ ...value, level: e.target.value as Level })}
          className={field}
        >
          <option value="junior">{s.levelJunior}</option>
          <option value="senior">{s.levelSenior}</option>
        </select>
      </div>
    </div>
  );
}
