// View: the exam-week streak freeze card.
import { useState } from 'react';
import { BookOpen } from 'lucide-react';
import { Button, Card } from '../../components/ui';
import { engagementStrings as s } from './strings';

/** One-tap exam-week pause. The wording is kind: nothing is lost. */
export function FreezeCard({ onFreeze }: { onFreeze: () => Promise<boolean> }) {
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'failed'>('idle');
  const press = async () => {
    setState('busy');
    setState((await onFreeze()) ? 'done' : 'failed');
  };
  return (
    <Card role="region" aria-labelledby="freeze-title" className="space-y-2">
      <h2 id="freeze-title" className="flex items-center gap-2">
        <BookOpen aria-hidden="true" size={20} className="text-accent-gold" />
        {s.freeze.title}
      </h2>
      <p className="text-muted">{s.freeze.text}</p>
      <Button variant="secondary" loading={state === 'busy'} onClick={press}>
        {s.freeze.button}
      </Button>
      {state === 'done' ? <p role="status">{s.freeze.done}</p> : null}
      {state === 'failed' ? <p role="alert">{s.freeze.failed}</p> : null}
    </Card>
  );
}
