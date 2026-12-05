// View: enter an invite code.
import { useState } from 'react';
import { Button, Field } from '../../components/ui';
import { inviteStrings as s } from './strings';
import type { RedeemResult } from './api';

export function InviteCode({ onRedeem }: { onRedeem: (code: string) => Promise<RedeemResult> }) {
  const [code, setCode] = useState('');
  const [result, setResult] = useState<RedeemResult | 'shape' | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^[A-Za-z0-9]{10}$/.test(code.trim())) return setResult('shape');
    setBusy(true);
    setResult(await onRedeem(code));
    setBusy(false);
  };
  const text = { shape: s.badShape, invalid: s.invalid, locked: s.locked, error: s.error } as const;
  return (
    <form onSubmit={(e) => void submit(e)} className="mx-auto max-w-reading space-y-4">
      <h1>{s.title}</h1>
      <p>{s.intro}</p>
      <Field label={s.label} value={code} onChange={(e) => setCode(e.target.value)} maxLength={20} autoComplete="off" />
      <Button type="submit" disabled={busy}>
        {s.button}
      </Button>
      {result === 'ok' ? <p role="status">{s.ok}</p> : result ? <p role="alert">{text[result]}</p> : null}
    </form>
  );
}
