import { useState } from 'react';
import { Button } from '../../components/ui';
import { Field } from '../auth/Field';
import { motionProblems } from './topics';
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
        <Field
          id="category"
          label={s.categoryLabel}
          hint={s.categoryHint}
          value={category}
          onChange={setCategory}
          error={tried && problems.category ? s[problems.category] : undefined}
        />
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
