// View: the form to share a resource link. It goes to the review queue.
import { useState } from 'react';
import { Button } from '../../components/ui';
import { Field } from '../auth/Field';
import { FORMATS, LEVELS, resourceProblems, type Format, type Level, type ResourceInput } from './resources';
import { resourceStrings as s } from './strings';

export interface ShareResourceProps {
  onSubmit: (input: ResourceInput) => Promise<void>;
}

const select = 'min-h-11 w-full rounded-input border border-border bg-surface px-3';

/** Resource form (PRD 5.3): title, https link, format, level, topic, one line. Goes to the review queue. */
export function ShareResource({ onSubmit }: ShareResourceProps) {
  const [v, setV] = useState<ResourceInput>({ title: '', url: '', format: 'guide', level: 'junior', topic: '', description: '' });
  const [tried, setTried] = useState(false);
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const problems = resourceProblems(v);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setTried(true);
    if (Object.keys(problems).length > 0) return;
    setState('sending');
    try {
      await onSubmit(v);
      setState('sent');
    } catch {
      setState('error');
    }
  }

  if (state === 'sent') {
    return (
      <div className="space-y-4">
        <h1>{s.shareTitle}</h1>
        <p role="status">{s.sent}</p>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <h1>{s.shareTitle}</h1>
      <p className="text-muted">{s.shareIntro}</p>
      <form onSubmit={submit} noValidate className="space-y-4">
        <Field id="res-title" label={s.titleLabel} value={v.title} onChange={(title) => setV({ ...v, title })} error={tried && problems.title ? s.titleError : undefined} />
        <Field id="res-url" label={s.urlLabel} hint={s.urlHint} value={v.url} onChange={(url) => setV({ ...v, url })} error={tried && problems.url ? s.urlError : undefined} />
        <div>
          <label htmlFor="res-format" className="block font-semibold">
            {s.formatLabel}
          </label>
          <select id="res-format" className={select} value={v.format} onChange={(e) => setV({ ...v, format: e.target.value as Format })}>
            {FORMATS.map((f) => (
              <option key={f} value={f}>
                {s.formats[f]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="res-level" className="block font-semibold">
            {s.levelLabel}
          </label>
          <select id="res-level" className={select} value={v.level} onChange={(e) => setV({ ...v, level: e.target.value as Level })}>
            {LEVELS.map((l) => (
              <option key={l} value={l}>
                {s.levels[l]}
              </option>
            ))}
          </select>
        </div>
        <Field id="res-topic" label={s.topicLabel} value={v.topic} onChange={(topic) => setV({ ...v, topic })} error={tried && problems.topic ? s.topicError : undefined} />
        <Field id="res-desc" label={s.descLabel} hint={s.descHint} value={v.description} onChange={(description) => setV({ ...v, description })} error={tried && problems.description ? s.descriptionError : undefined} />
        <p className="text-muted">{s.noPersonalData}</p>
        {state === 'error' ? (
          <p role="alert" className="text-danger">
            {s.sendError}
          </p>
        ) : null}
        <Button type="submit" disabled={state === 'sending'}>
          {s.send}
        </Button>
      </form>
    </div>
  );
}
