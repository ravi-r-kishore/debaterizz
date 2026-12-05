// View: the adult mentor application form.
import { useState } from 'react';
import { Button, Field } from '../../components/ui';
import { mentorStrings as s } from './strings';
import type { ApplyResult } from './api';

export function MentorApply({ onApply }: { onApply: (name: string, institution: string) => Promise<ApplyResult> }) {
  const [name, setName] = useState('');
  const [inst, setInst] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [result, setResult] = useState<ApplyResult | 'missing' | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !inst.trim() || !agreed) return setResult('missing');
    setBusy(true);
    setResult(await onApply(name, inst));
    setBusy(false);
  };
  return (
    <form onSubmit={(e) => void submit(e)} className="mx-auto max-w-reading space-y-4">
      <h1>{s.title}</h1>
      <p>{s.intro}</p>
      <Field label={s.name} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
      <Field label={s.institution} value={inst} onChange={(e) => setInst(e.target.value)} maxLength={100} />
      <label className="flex min-h-11 items-center gap-2">
        <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="size-5" /> {s.conduct}
      </label>
      <Button type="submit" disabled={busy}>
        {s.button}
      </Button>
      {result ? <p role={result === 'ok' ? 'status' : 'alert'}>{s[result]}</p> : null}
    </form>
  );
}
