import { useState } from 'react';
import { BadgeCheck } from 'lucide-react';
import { Button } from '../../components/ui';
import { verifyStrings as s } from './verifyStrings';

export interface FacultyVerifyToggleProps {
  verified: boolean;
  onSet: (on: boolean) => Promise<void>;
}

/** Mentor and council only (UX review): mark a dossier Faculty Verified, or take the badge off. The database checks the role. */
export function FacultyVerifyToggle({ verified, onSet }: FacultyVerifyToggleProps) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; bad: boolean } | null>(null);
  const run = async () => {
    setBusy(true);
    try {
      await onSet(!verified);
      setMsg({ text: verified ? s.removed : s.added, bad: false });
    } catch {
      setMsg({ text: s.failed, bad: true });
    } finally {
      setBusy(false);
    }
  };
  return (
    <section aria-label={s.label} className="space-y-2 rounded-card border border-border bg-surface p-4">
      <p className="flex items-center gap-2 font-semibold">
        <BadgeCheck aria-hidden="true" size={20} className="text-brand" />
        {verified ? s.isVerified : s.notVerified}
      </p>
      <p className="text-sm text-muted">{s.help}</p>
      <Button variant={verified ? 'secondary' : 'primary'} loading={busy} onClick={() => void run()}>
        {verified ? s.remove : s.add}
      </Button>
      {msg ? <p role={msg.bad ? 'alert' : 'status'}>{msg.text}</p> : null}
    </section>
  );
}
