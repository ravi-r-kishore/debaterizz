import { useState } from 'react';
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
    <form onSubmit={(e) => void submit(e)}>
      <h1>{s.title}</h1>
      <p>{s.intro}</p>
      <label>
        {s.name}
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
      </label>
      <label>
        {s.institution}
        <input value={inst} onChange={(e) => setInst(e.target.value)} maxLength={100} />
      </label>
      <label>
        <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} /> {s.conduct}
      </label>
      <button type="submit" disabled={busy}>
        {s.button}
      </button>
      {result ? <p role={result === 'ok' ? 'status' : 'alert'}>{s[result]}</p> : null}
    </form>
  );
}
