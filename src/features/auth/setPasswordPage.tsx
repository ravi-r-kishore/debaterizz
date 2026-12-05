// Page: /set-password, reached from an invite or password-reset email link.
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getSupabase } from '../../lib/supabase';
import { Button } from '../../components/ui/Button';
import { Field } from './Field';
import {
  currentRole,
  destinationForRole,
  passwordProblem,
  passwordStrength,
  saveNewPassword,
} from './setPassword';
import { authStrings as s } from './strings';

type Phase = 'checking' | 'ready' | 'expired';
const GRACE_MS = 1500;

/** Invite and recovery links sign the person in; this page then asks for a new password. */
export function SetPasswordPage({ db }: { db?: SupabaseClient }) {
  const nav = useNavigate();
  const [client] = useState(() => db ?? getSupabase());
  const [phase, setPhase] = useState<Phase>('checking');
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    const { data } = client.auth.onAuthStateChange((event) => {
      if (alive && (event === 'SIGNED_IN' || event === 'PASSWORD_RECOVERY')) setPhase('ready');
    });
    void client.auth.getSession().then(({ data: d }) => {
      if (!alive) return;
      if (d.session) setPhase('ready');
      else setTimeout(() => alive && setPhase((p) => (p === 'checking' ? 'expired' : p)), GRACE_MS);
    });
    return () => {
      alive = false;
      data.subscription.unsubscribe();
    };
  }, [client]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const problem = passwordProblem(password, again);
    setError(problem);
    if (problem) return;
    setBusy(true);
    const saved = await saveNewPassword(client, password);
    if (!saved) {
      setBusy(false);
      setError(s.setPasswordFailed);
      return;
    }
    nav(destinationForRole(await currentRole(client)), { replace: true });
  }

  if (phase === 'checking') return <p role="status">{s.setPasswordChecking}</p>;
  if (phase === 'expired') {
    return (
      <div className="space-y-4">
        <h1>{s.setPasswordTitle}</h1>
        <p>{s.setPasswordExpired}</p>
        <Link to="/forgot-password">{s.setPasswordNewLink}</Link>
      </div>
    );
  }
  const strength = passwordStrength(password);
  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <h1>{s.setPasswordTitle}</h1>
      <p className="text-muted">{s.setPasswordIntro}</p>
      <Field
        id="new-password"
        label={s.setPasswordNew}
        type="password"
        value={password}
        onChange={setPassword}
        autoComplete="new-password"
        hint={password ? s.strength[strength] : s.setPasswordHint}
      />
      <Field
        id="new-password-again"
        label={s.setPasswordAgain}
        type="password"
        value={again}
        onChange={setAgain}
        autoComplete="new-password"
        error={error}
      />
      <Button type="submit" loading={busy}>
        {busy ? s.setPasswordSaving : s.setPasswordSave}
      </Button>
    </form>
  );
}
