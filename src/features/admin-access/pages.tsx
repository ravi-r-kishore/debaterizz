// Authenticator app (TOTP) screens for council and operator accounts, and AdminGuard, the layout route
// that sends an admin below aal2 to enrol or verify first. The database checks aal2 again on every call.
import { useEffect, useState, type FormEvent } from 'react';
import { Navigate, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getSupabase } from '../../lib/supabase';
import { Button } from '../../components/ui/Button';
import { Field } from '../auth/Field';
import {
  checkCode,
  guardResult,
  isAdminRole,
  loadStanding,
  redeemRecoveryCode,
  safeNext,
  startEnrolment,
  validCode,
  validRecoveryCode,
  verifiedFactorId,
  type Enrolment,
  type Standing,
} from './mfa';
import { mfaStrings as s } from './strings';

interface Props {
  db?: SupabaseClient;
}

function useStanding(client: SupabaseClient) {
  const [st, setSt] = useState<Standing | null>(null);
  useEffect(() => {
    let alive = true;
    void loadStanding(client)
      .then((v) => alive && setSt(v))
      .catch(() => alive && setSt({ role: null, aal: null, hasFactor: false }));
    return () => {
      alive = false;
    };
  }, [client]);
  return st;
}

/** Layout route. Sends an admin who has not passed the authenticator to enrol or verify, then back here. */
export function AdminGuard({ db }: Props) {
  const [client] = useState(() => db ?? getSupabase());
  const st = useStanding(client);
  const loc = useLocation();
  if (!st) return <h1>{s.loading}</h1>;
  const need = loc.pathname.startsWith('/operator') ? 'operator' : 'council';
  const r = guardResult(st, need);
  if (r === 'pass') return <Outlet />;
  const target = r === 'enrol' ? '/enrol-authenticator' : '/verify-authenticator';
  return <Navigate to={`${target}?next=${encodeURIComponent(loc.pathname)}`} replace />;
}

function CodeForm({
  onCode,
  busy,
  error,
}: {
  onCode: (c: string) => void;
  busy: boolean;
  error?: string;
}) {
  const [code, setCode] = useState('');
  const [local, setLocal] = useState<string>();
  function submit(e: FormEvent) {
    e.preventDefault();
    if (!validCode(code)) return setLocal(s.codeInvalid);
    setLocal(undefined);
    onCode(code);
  }
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <Field
        id="otp"
        label={s.codeLabel}
        value={code}
        onChange={setCode}
        error={local ?? error}
        autoComplete="one-time-code"
      />
      <Button type="submit" loading={busy}>
        {busy ? s.checking : s.check}
      </Button>
    </form>
  );
}

function useCodeCheck(client: SupabaseClient, factorId: string | null) {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  async function run(code: string) {
    if (!factorId) return;
    setBusy(true);
    const ok = await checkCode(client, factorId, code);
    if (ok) return nav(safeNext(params.get('next')), { replace: true });
    setBusy(false);
    setError(s.codeWrong);
  }
  return { run, busy, error };
}

export function EnrolAuthenticatorPage({ db }: Props) {
  const [client] = useState(() => db ?? getSupabase());
  const st = useStanding(client);
  const [enrol, setEnrol] = useState<Enrolment | null>(null);
  const [failed, setFailed] = useState(false);
  const check = useCodeCheck(client, enrol?.factorId ?? null);
  const admin = st ? isAdminRole(st.role) : false;
  useEffect(() => {
    if (!admin) return;
    let alive = true;
    void startEnrolment(client).then((e) => {
      if (!alive) return;
      if (e) setEnrol(e);
      else setFailed(true);
    });
    return () => {
      alive = false;
      setEnrol(null); // the secret does not outlive this screen
    };
  }, [client, admin]);
  if (!st) return <p role="status">{s.loading}</p>;
  if (!admin) return <Navigate to="/" replace />;
  return (
    <div className="space-y-4">
      <h1>{s.enrolTitle}</h1>
      <p>{s.enrolIntro}</p>
      {failed ? <p role="alert">{s.enrolFailed}</p> : null}
      {enrol ? (
        <>
          <img src={enrol.qr} alt={s.qrAlt} width={200} height={200} loading="lazy" />
          <p>{s.manualKey}</p>
          <p>
            <code>{enrol.secret}</code>
          </p>
          <p className="text-muted">{s.secretNote}</p>
          <CodeForm onCode={check.run} busy={check.busy} error={check.error} />
        </>
      ) : null}
    </div>
  );
}

function RecoveryForm({ client }: { client: SupabaseClient }) {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  if (!open) {
    return (
      <Button type="button" variant="secondary" onClick={() => setOpen(true)}>
        {s.lostButton}
      </Button>
    );
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!validRecoveryCode(code)) return setError(s.recoveryInvalid);
    setError(undefined);
    setBusy(true);
    const ok = await redeemRecoveryCode(client, code);
    if (ok) {
      const next = encodeURIComponent(safeNext(params.get('next')));
      return nav(`/enrol-authenticator?next=${next}`, { replace: true });
    }
    setBusy(false);
    setError(s.recoveryWrong);
  }
  return (
    <form onSubmit={(e) => void submit(e)} noValidate className="space-y-4">
      <p>{s.recoveryIntro}</p>
      <Field
        id="recovery"
        label={s.recoveryLabel}
        value={code}
        onChange={setCode}
        error={error}
        autoComplete="off"
      />
      <Button type="submit" loading={busy}>
        {busy ? s.checking : s.recoveryUse}
      </Button>
    </form>
  );
}

export function VerifyAuthenticatorPage({ db }: Props) {
  const [client] = useState(() => db ?? getSupabase());
  const st = useStanding(client);
  const [factorId, setFactorId] = useState<string | null>(null);
  const check = useCodeCheck(client, factorId);
  const admin = st ? isAdminRole(st.role) : false;
  useEffect(() => {
    if (admin) void verifiedFactorId(client).then(setFactorId);
  }, [client, admin]);
  if (!st) return <p role="status">{s.loading}</p>;
  if (!admin) return <Navigate to="/" replace />;
  return (
    <div className="space-y-4">
      <h1>{s.verifyTitle}</h1>
      <p>{s.verifyIntro}</p>
      <CodeForm onCode={check.run} busy={check.busy} error={check.error} />
      <RecoveryForm client={client} />
    </div>
  );
}
