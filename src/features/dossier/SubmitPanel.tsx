// View: the checklist and button that send a dossier to the review queue.
import { useId, useState } from 'react';
import type { DossierSections } from './model';
import { allChecked, checklist, type CheckKey } from './submit';
import { submitStrings as s } from './submitStrings';

export interface SubmitPanelProps {
  motion: string;
  sections: DossierSections;
  body: string;
  /** Shown when this draft replaces an approved dossier. */
  isNewVersion?: boolean;
  onSubmit: () => Promise<void>;
}

/** The submit checklist. The button stays off until every line is true. */
export function SubmitPanel({ motion, sections, body, isNewVersion = false, onSubmit }: SubmitPanelProps) {
  const [mine, setMine] = useState(false);
  const [state, setState] = useState<'idle' | 'busy' | 'sent' | 'failed'>('idle');
  const mineId = useId();
  const checks = checklist(motion, sections, body, mine);
  const ready = allChecked(checks);

  async function send() {
    setState('busy');
    try {
      await onSubmit();
      setState('sent');
    } catch {
      setState('failed');
    }
  }

  const auto = (['motion', 'case', 'limits', 'links'] as CheckKey[]).map((k) => (
    <li key={k}>
      <span aria-hidden="true">{checks[k] ? '✓ ' : '○ '}</span>
      <span className="sr-only">{checks[k] ? 'Done: ' : 'Not yet: '}</span>
      {s.checks[k]}
    </li>
  ));

  return (
    <section aria-labelledby={`${mineId}-h`} className="space-y-3 rounded-input border border-border bg-surface p-4">
      <h2 id={`${mineId}-h`} className="text-lg font-bold">
        {s.checklistTitle}
      </h2>
      {isNewVersion ? <p role="note">{s.versionNote}</p> : null}
      <ul className="space-y-1">{auto}</ul>
      <div className="flex items-center gap-2">
        <input id={mineId} type="checkbox" className="size-6" checked={mine} onChange={(e) => setMine(e.target.checked)} />
        <label htmlFor={mineId}>{s.checks.mine}</label>
      </div>
      {!ready ? <p className="text-muted">{s.notReady}</p> : null}
      <button
        type="button"
        disabled={!ready || state === 'busy' || state === 'sent'}
        onClick={() => void send()}
        className="min-h-12 rounded-full bg-primary px-6 font-semibold text-on-solid disabled:opacity-50"
      >
        {state === 'busy' ? s.submitting : s.submit}
      </button>
      <p role="status" aria-live="polite">
        {state === 'sent' ? s.submitted : state === 'failed' ? s.submitFailed : ''}
      </p>
    </section>
  );
}
