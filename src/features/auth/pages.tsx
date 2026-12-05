import { useEffect, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { loadViewer, postLoginPath } from '../session/viewer';
import { getSupabase } from '../../lib/supabase';
import { registerParent, emailSignupEnabled } from '../register-parent/registerParent';
import { strings as registerStrings } from '../register-parent/strings';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Art } from '../../components/art/Art';
import { Field } from './Field';
import { TurnstileBox } from './TurnstileBox';
import {
  adultLogin,
  requestPasswordReset,
  studentLogin,
  validateEmailLogin,
  validateSignup,
  validateStudentLogin,
  type FieldErrors,
} from './authApi';
import { authStrings as s } from './strings';

const linkClass = 'inline-flex min-h-11 items-center font-semibold text-brand underline';

/** Email of someone signed in with Google who has not registered yet (T-176). */
function usePendingEmail(): string | undefined {
  const [email, setEmail] = useState<string>();
  useEffect(() => {
    let live = true;
    loadViewer(getSupabase())
      .then((v) => live && setEmail(v.pendingEmail))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  return email;
}

/** The reason in an OAuth return (`error_description` in the query or the hash), if any. */
function oauthErrorFromUrl(search: string): string | null {
  const read = (raw: string) => {
    const p = new URLSearchParams(raw.replace(/^[?#]/, ''));
    return p.has('error') || p.has('error_description')
      ? (p.get('error_description') ?? '').trim()
      : null;
  };
  const found = read(search) ?? read(window.location.hash);
  return found === null ? null : s.oauthError(found.slice(0, 120));
}

function PendingNotice({ email }: { email: string }) {
  return (
    <div className="space-y-2">
      <p role="status">{s.pendingStatus(email)}</p>
      <Button
        type="button"
        variant="secondary"
        onClick={() =>
          void getSupabase()
            .auth.signOut()
            .finally(() => window.location.assign('/'))
        }
      >
        {s.logOut}
      </Button>
    </div>
  );
}

type Tab = 'student' | 'parent' | 'adult';
const tabs: Tab[] = ['student', 'parent', 'adult'];

export function LoginPage() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const pendingEmail = usePendingEmail();
  const [tab, setTab] = useState<Tab>('student');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<FieldErrors<'username' | 'email' | 'password'>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [captcha, setCaptcha] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string>();
  const [captchaReset, setCaptchaReset] = useState(0);
  const siteKey = (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined) || undefined;

  function onTabKey(e: KeyboardEvent, i: number) {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = tabs[(i + step + tabs.length) % tabs.length]!;
    setTab(next);
    setErrors({});
    setFormError(null);
    document.getElementById(`tab-${next}`)?.focus();
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const found =
      tab === 'student'
        ? validateStudentLogin({ username, password })
        : validateEmailLogin({ email, password });
    setErrors(found);
    setFormError(null);
    if (Object.keys(found).length) return;
    setBusy(true);
    const db = getSupabase();
    try {
      const r =
        tab === 'student'
          ? await studentLogin(db, { username, password, captchaToken })
          : await adultLogin(db, { email, password });
      if (r.ok) {
        const { role } = await loadViewer(db);
        nav(postLoginPath(role, params.get('next')), { replace: true });
        return;
      }
      setFormError(r.error ?? s.loginFailed);
      setCaptcha(r.captchaRequired === true);
      // A Turnstile token works once: drop it and ask for a fresh one.
      setCaptchaToken(undefined);
      setCaptchaReset((n) => n + 1);
    } catch {
      setFormError(s.loginFailed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid items-center gap-8 md:grid-cols-2">
      <div className="space-y-4">
        <h1>{s.loginTitle}</h1>
        {pendingEmail ? (
          <div className="space-y-2">
            <p role="status">{s.pendingStatus(pendingEmail)}</p>
            <Link to="/signup" className={linkClass}>
              {s.finishSignup}
            </Link>
          </div>
        ) : null}
        <div role="tablist" aria-label={s.tabsLabel} className="flex flex-wrap gap-2">
          {tabs.map((t, i) => (
            <button
              key={t}
              id={`tab-${t}`}
              role="tab"
              type="button"
              aria-selected={tab === t}
              aria-controls="login-panel"
              className={`min-h-11 rounded-full border px-4 font-semibold ${
                tab === t
                  ? 'border-transparent bg-brand text-on-brand'
                  : 'border-border bg-surface text-text'
              }`}
              tabIndex={tab === t ? 0 : -1}
              onClick={() => {
                setTab(t);
                setErrors({});
                setFormError(null);
              }}
              onKeyDown={(e) => onTabKey(e, i)}
            >
              {s.tabs[t]}
            </button>
          ))}
        </div>
        <div id="login-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
          <form onSubmit={onSubmit} noValidate className="space-y-4">
            {tab === 'student' ? (
              <>
                <p className="text-muted">{s.studentHelp}</p>
                <Field
                  id="username"
                  label={s.username}
                  value={username}
                  onChange={setUsername}
                  error={errors.username}
                  autoComplete="username"
                />
              </>
            ) : (
              <>
                <p className="text-muted">{tab === 'parent' ? s.parentHelp : s.adultHelp}</p>
                <Field
                  id="email"
                  label={s.email}
                  type="email"
                  value={email}
                  onChange={setEmail}
                  error={errors.email}
                  autoComplete="email"
                />
              </>
            )}
            <Field
              id="password"
              label={s.password}
              type="password"
              value={password}
              onChange={setPassword}
              error={errors.password}
              autoComplete="current-password"
            />
            {captcha && tab === 'student' ? (
              siteKey ? (
                <div className="space-y-2">
                  <p role="status">{s.captchaNeeded}</p>
                  <TurnstileBox
                    siteKey={siteKey}
                    onToken={setCaptchaToken}
                    resetKey={captchaReset}
                  />
                </div>
              ) : (
                <p role="status">{s.captchaWait}</p>
              )
            ) : null}
            {formError ? (
              <p role="alert" className="text-danger">
                {formError}
              </p>
            ) : null}
            <Button type="submit" loading={busy}>
              {busy ? s.submitting : s.submit}
            </Button>
          </form>
        </div>
        {tab === 'student' ? (
          <p className="text-muted">{s.studentForgot}</p>
        ) : (
          <p>
            <Link to="/forgot-password" className={linkClass}>
              {s.forgot}
            </Link>
          </p>
        )}
        <p>
          <Link to="/signup" className={linkClass}>
            {s.noAccount}
          </Link>
        </p>
      </div>
      <Art name="hero-mobile" className="hidden h-auto w-full rounded-panel md:block" />
    </div>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string>();
  const [sent, setSent] = useState(false);
  const enabled = emailSignupEnabled(import.meta.env as Record<string, unknown>);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const found = validateEmailLogin({ email, password: 'x' });
    setError(found.email);
    if (found.email) return;
    try {
      await requestPasswordReset(getSupabase(), email, `${window.location.origin}/set-password`);
    } catch {
      // The answer is the same either way, so nothing is revealed.
    }
    setSent(true);
  }

  return (
    <div className="space-y-4">
      <h1>{s.forgotTitle}</h1>
      <p className="text-muted">{s.forgotIntro}</p>
      {!enabled ? <p role="status">{s.forgotUnavailable}</p> : null}
      {sent ? (
        <p role="status">{s.forgotSent}</p>
      ) : (
        <form onSubmit={onSubmit} noValidate className="space-y-4">
          <Field
            id="email"
            label={s.email}
            type="email"
            value={email}
            onChange={setEmail}
            error={error}
            autoComplete="email"
          />
          <Button type="submit" disabled={!enabled}>
            {s.forgotSend}
          </Button>
        </form>
      )}
    </div>
  );
}

export function SignupPage() {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [declared, setDeclared] = useState(false);
  const [errors, setErrors] = useState<FieldErrors<'code' | 'name' | 'declared'>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const emailOn = emailSignupEnabled(import.meta.env as Record<string, unknown>);
  const pendingEmail = usePendingEmail();
  const { search } = useLocation();
  const returnError = oauthErrorFromUrl(search);

  async function google() {
    await getSupabase().auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/signup` },
    });
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const found = validateSignup({ code, name, declared });
    setErrors(found);
    setMessage(null);
    if (Object.keys(found).length) return;
    setBusy(true);
    const result = await registerParent(getSupabase(), {
      displayName: name.trim(),
      declared,
      code: code.trim(),
    });
    setBusy(false);
    setMessage(registerStrings.results[result]);
    setDone(result === 'ok' || result === 'already_registered');
  }

  return (
    <div className="space-y-4">
      <h1>{s.signupTitle}</h1>
      <p className="text-muted">{s.signupIntro}</p>
      {returnError ? (
        <p role="alert" className="text-danger">
          {returnError}
        </p>
      ) : null}
      {pendingEmail ? <PendingNotice email={pendingEmail} /> : null}
      <div className="flex flex-wrap gap-3">
        <Button
          type="button"
          variant="secondary"
          disabled={!!pendingEmail}
          onClick={() => void google()}
        >
          {pendingEmail ? s.signedInGoogle : s.continueGoogle}
        </Button>
        {!emailOn ? <p className="text-muted">{registerStrings.emailDisabled}</p> : null}
      </div>
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <Field
          id="code"
          label={registerStrings.inviteLabel}
          hint={registerStrings.inviteHelp}
          value={code}
          onChange={setCode}
          error={errors.code}
          autoComplete="off"
        />
        <Field
          id="name"
          label={registerStrings.nameLabel}
          value={name}
          onChange={setName}
          error={errors.name}
          autoComplete="name"
        />
        <div className="space-y-1">
          <p className="text-muted">{registerStrings.declarationDraftNote}</p>
          <label className="flex items-start gap-2">
            <input
              type="checkbox"
              className="mt-1 size-5"
              checked={declared}
              aria-invalid={errors.declared ? true : undefined}
              aria-describedby={errors.declared ? 'declared-error' : undefined}
              onChange={(e) => setDeclared(e.target.checked)}
            />
            {registerStrings.declaration}
          </label>
          {errors.declared ? (
            <p id="declared-error" role="alert" className="text-danger">
              {errors.declared}
            </p>
          ) : null}
        </div>
        {message ? (
          <p role={done ? 'status' : 'alert'} className={done ? undefined : 'text-danger'}>
            {message}
          </p>
        ) : null}
        <Button type="submit" loading={busy} disabled={done}>
          {busy ? s.registering : registerStrings.submit}
        </Button>
      </form>
      <p>
        <Link to="/login" className={linkClass}>
          {s.loginTitle}
        </Link>
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        {[
          { title: s.collectTitle, items: s.collect },
          { title: s.neverTitle, items: s.never },
        ].map((g) => (
          <Card key={g.title} className="space-y-2">
            <h2 className="text-lg">{g.title}</h2>
            <ul className="list-disc space-y-1 pl-5">
              {g.items.map((x) => (
                <li key={x} data-testid="promise-item">
                  {x}
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
    </div>
  );
}
