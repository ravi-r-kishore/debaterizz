import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/ui';
import { Field } from '../auth/Field';
import { MOTION_CATEGORIES, motionProblems } from './topics';
import { topicStrings as s } from './strings';

export interface ProposeMotionProps {
  onSubmit: (input: { motion: string; why: string; category: string }) => Promise<void>;
}

/** Motion idea form (PRD 5.4): motion text, one line on why, category. Goes to the review queue. */
export function ProposeMotion({ onSubmit }: ProposeMotionProps) {
  const [motion, setMotion] = useState('');
  const [why, setWhy] = useState('');
  const [category, setCategory] = useState('');
  const [tried, setTried] = useState(false);
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const problems = motionProblems(motion, why, category);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setTried(true);
    if (problems.motion || problems.why || problems.category) return;
    setState('sending');
    try {
      await onSubmit({ motion, why, category });
      setState('sent');
    } catch {
      setState('error');
    }
  }

  if (state === 'sent') {
    return (
      <div className="space-y-4">
        <h1>{s.proposeTitle}</h1>
        <p role="status">{s.sent}</p>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/topics/mine"
            className="inline-flex min-h-11 items-center rounded-full bg-brand px-5 font-semibold text-on-brand shadow-glow"
          >
            {s.myMotions}
          </Link>
          <Button
            variant="secondary"
            onClick={() => {
              setMotion('');
              setWhy('');
              setCategory('');
              setTried(false);
              setState('idle');
            }}
          >
            {s.proposeAnother}
          </Button>
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <h1>{s.proposeTitle}</h1>
      <p className="text-muted">{s.proposeIntro}</p>
      <form onSubmit={submit} noValidate className="space-y-4">
        <Field
          id="motion"
          label={s.motionLabel}
          hint={s.motionHint}
          value={motion}
          onChange={setMotion}
          error={tried && problems.motion ? s[problems.motion] : undefined}
        />
        <Field
          id="why"
          label={s.whyLabel}
          hint={s.whyHint}
          value={why}
          onChange={setWhy}
          error={tried && problems.why ? s[problems.why] : undefined}
        />
        <div className="space-y-1">
          <label htmlFor="category" className="block font-medium">
            {s.categoryLabel}
          </label>
          <select
            id="category"
            value={category}
            aria-describedby="category-hint"
            onChange={(e) => setCategory(e.target.value)}
            className="min-h-11 w-full rounded-input border border-border bg-surface px-3 text-text"
          >
            <option value="">{s.categoryPick}</option>
            {MOTION_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <p id="category-hint" className="text-sm text-muted">
            {s.categoryHint}
          </p>
        </div>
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
