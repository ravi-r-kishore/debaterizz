import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { loadViewer, postLoginPath } from '../session/viewer';
import { getSupabase } from '../../lib/supabase';
import {
  registerParent,
  emailSignupEnabled,
  microsoftSigninEnabled,
} from '../register-parent/registerParent';
import { strings as registerStrings } from '../register-parent/strings';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Art } from '../../components/art/Art';
import { Field } from './Field';
import { TurnstileBox } from './TurnstileBox';
import {
  adultLogin,
  requestPasswordReset,
  loginKind,
  studentLogin,
  validateEmailLogin,
  validateLogin,
  validateSignup,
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
  return <p role="status">{s.pendingStatus(email)}</p>;
}

/** After registering: one clear success card with the next step, instead of the spent form. */
function RegisteredCard() {
  return (
    <Card role="status" className="space-y-4 p-6">
      <h1 className="text-3xl">{s.registeredTitle}</h1>
      <p>{s.registeredBody}</p>
      <ol className="list-decimal space-y-1 pl-6 text-muted">
        {s.registeredSteps.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ol>
      <Link
        to="/parent/add-child"
        className="inline-flex min-h-12 items-center rounded-full bg-brand px-6 font-semibold text-on-brand shadow-glow"
      >
        {s.addChildNow}
      </Link>
    </Card>
  );
}

export function LoginPage() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const pendingEmail = usePendingEmail();
  const [id, setId] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<FieldErrors<'id' | 'password'>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [captcha, setCaptcha] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string>();
  const [captchaReset, setCaptchaReset] = useState(0);
  const siteKey = (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined) || undefined;
  // One box for everyone (Ravi, 2026-12-05): an @ means an email account, otherwise a student username.
  const kind = loginKind(id);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const found = validateLogin({ id, password });
    setErrors(found);
    setFormError(null);
    if (Object.keys(found).length) return;
    setBusy(true);
    const db = getSupabase();
    try {
      const r =
        kind === 'student'
          ? await studentLogin(db, { username: id, password, captchaToken })
          : await adultLogin(db, { email: id.trim(), password });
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
            <Link to="/signup?as=parent" className={linkClass}>
              {s.finishSignup}
            </Link>
          </div>
        ) : null}
        <p className="text-muted">{s.loginIntro}</p>
        <form onSubmit={onSubmit} noValidate className="space-y-4">
          <Field
            id="login-id"
            label={s.loginId}
            value={id}
            onChange={setId}
            error={errors.id}
            autoComplete="username"
          />
          <Field
            id="password"
            label={s.password}
            type="password"
            value={password}
            onChange={setPassword}
            error={errors.password}
            autoComplete="current-password"
          />
          {captcha && kind === 'student' ? (
            siteKey ? (
              <div className="space-y-2">
                <p role="status">{s.captchaNeeded}</p>
                <TurnstileBox siteKey={siteKey} onToken={setCaptchaToken} resetKey={captchaReset} />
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
        {/* "New here?" sits above the password help, as a real button (Kashvi, 2026-12-17). */}
        <Link
          to="/signup"
          className="inline-flex min-h-11 items-center rounded-full border border-border px-6 font-semibold hover:bg-surface-raised"
        >
          {s.noAccount}
        </Link>
        <div className="space-y-1 border-t border-line pt-4">
          <p className="font-semibold">{s.forgotGroup}</p>
          <p>
            <Link to="/forgot-password" className={linkClass}>
              {s.forgot}
            </Link>
          </p>
          <p className="text-sm text-muted">{s.studentForgot}</p>
        </div>
      </div>
      <Art
        name="login-desk"
        className="hidden h-auto w-full max-w-md justify-self-center rounded-panel md:block"
      />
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

/** /signup: choose student or parent first, so each gets its own page (Kashvi, 2026-12-17). */
export function SignupPage() {
  const [params] = useSearchParams();
  const pendingEmail = usePendingEmail();
  const { search } = useLocation();
  const as = params.get('as');
  // Someone back from Google or Microsoft who has not registered yet is always on the parent form.
  if (pendingEmail || as === 'parent' || oauthErrorFromUrl(search)) {
    return <ParentSignup pendingEmail={pendingEmail} />;
  }
  if (as === 'student') return <StudentSignup />;
  return <ChooseSignup />;
}

const choiceClass =
  'flex h-full flex-col gap-3 rounded-panel border border-border bg-surface p-4 text-text hover:bg-surface-raised';

function ChooseSignup() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1>{s.chooseTitle}</h1>
        <p className="text-muted">{s.chooseIntro}</p>
      </div>
      <ul className="grid gap-4 sm:grid-cols-2">
        {[
          {
            to: '/signup?as=student',
            art: 'signup-student' as const,
            title: s.chooseStudent,
            text: s.chooseStudentText,
          },
          {
            to: '/signup?as=parent',
            art: 'signup-parent' as const,
            title: s.chooseParent,
            text: s.chooseParentText,
          },
        ].map((c) => (
          <li key={c.to}>
            <Link to={c.to} className={choiceClass} data-testid="signup-choice">
              <Art
                name={c.art}
                className="aspect-square w-full rounded-card object-cover object-[center_30%]"
              />
              <span className="text-xl font-bold">{c.title}</span>
              <span className="text-muted">{c.text}</span>
            </Link>
          </li>
        ))}
      </ul>
      <p>
        <Link to="/login" className={linkClass}>
          {s.haveAccount}
        </Link>
      </p>
    </div>
  );
}

function StudentSignup() {
  const [copied, setCopied] = useState(false);
  const parentLink = `${window.location.origin}/signup?as=parent`;
  return (
    <div className="grid items-center gap-8 md:grid-cols-2">
      <div className="space-y-4">
        <h1>{s.studentTitle}</h1>
        <p className="text-muted">{s.studentIntro}</p>
        <ol className="list-decimal space-y-2 pl-6">
          {s.studentSteps.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ol>
        <div className="flex flex-wrap gap-3">
          <Button
            type="button"
            onClick={() =>
              void navigator.clipboard
                ?.writeText(parentLink)
                .then(() => setCopied(true))
                .catch(() => undefined)
            }
          >
            {s.copyParentLink}
          </Button>
          <Link
            to="/signup?as=parent"
            className="inline-flex min-h-11 items-center rounded-full border border-border px-6 font-semibold hover:bg-surface-raised"
          >
            {s.iAmParent}
          </Link>
        </div>
        {copied ? <p role="status">{s.copiedParentLink}</p> : null}
        <p>
          <Link to="/signup" className={linkClass}>
            {s.backToChoice}
          </Link>
        </p>
      </div>
      <Art
        name="signup-student"
        className="hidden h-auto w-full max-w-md justify-self-center rounded-panel md:block"
      />
    </div>
  );
}

function ParentSignup({ pendingEmail }: { pendingEmail?: string }) {
  const [name, setName] = useState('');
  const [declared, setDeclared] = useState(false);
  const [errors, setErrors] = useState<FieldErrors<'name' | 'declared'>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const env = import.meta.env as Record<string, unknown>;
  const emailOn = emailSignupEnabled(env);
  const microsoftOn = microsoftSigninEnabled(env);
  const { search } = useLocation();
  const returnError = oauthErrorFromUrl(search);

  async function oauth(provider: 'google' | 'azure') {
    await getSupabase().auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: `${window.location.origin}/signup?as=parent`,
        // Azure needs the email scope to return the address (Supabase docs, Azure provider).
        ...(provider === 'azure' ? { scopes: 'email' } : {}),
      },
    });
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const found = validateSignup({ name, declared });
    setErrors(found);
    setMessage(null);
    if (Object.keys(found).length) return;
    setBusy(true);
    const db = getSupabase();
    const result = await registerParent(db, { displayName: name.trim(), declared });
    setBusy(false);
    const ok = result === 'ok' || result === 'already_registered';
    setMessage(ok ? null : registerStrings.results[result]);
    setDone(ok);
    // The header still thinks sign-up is unfinished; a session refresh makes it load the new profile.
    if (ok) void db.auth.refreshSession().catch(() => undefined);
  }

  if (done) {
    return (
      <div className="grid items-start gap-8 md:grid-cols-[3fr_2fr]">
        <RegisteredCard />
        <Art
          name="signup-parent"
          className="hidden h-auto w-full max-w-sm justify-self-center rounded-panel md:block"
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid items-start gap-8 md:grid-cols-[3fr_2fr]">
        <div className="space-y-4">
          <h1>{pendingEmail ? s.finishTitle : s.signupTitle}</h1>
          <p className="text-muted">{pendingEmail ? s.finishIntro : s.signupIntro}</p>
          {returnError ? (
            <p role="alert" className="text-danger">
              {returnError}
            </p>
          ) : null}
          {pendingEmail ? (
            <PendingNotice email={pendingEmail} />
          ) : (
            <div className="flex flex-wrap gap-3">
              <Button type="button" variant="secondary" onClick={() => void oauth('google')}>
                {s.continueGoogle}
              </Button>
              {microsoftOn ? (
                <Button type="button" variant="secondary" onClick={() => void oauth('azure')}>
                  {s.continueMicrosoft}
                </Button>
              ) : null}
              {!emailOn ? <p className="text-muted">{registerStrings.emailDisabled}</p> : null}
            </div>
          )}
          <form onSubmit={onSubmit} noValidate className="space-y-4">
            <Field
              id="name"
              label={registerStrings.nameLabel}
              value={name}
              onChange={setName}
              error={errors.name}
              autoComplete="name"
            />
            <div className="space-y-1">
              <label className="flex items-start gap-2">
                <input
                  type="checkbox"
                  className="mt-1 size-5"
                  checked={declared}
                  aria-invalid={errors.declared ? true : undefined}
                  aria-describedby={errors.declared ? 'declared-error' : undefined}
                  onChange={(e) => setDeclared(e.target.checked)}
                />
                <span>
                  {registerStrings.declaration}{' '}
                  {/* Legal wording stays marked as a draft until HUMAN-TODO H-8 (CLAUDE.md rule 8). */}
                  <span className="text-sm text-muted">
                    ({registerStrings.declarationDraftNote})
                  </span>
                </span>
              </label>
              {errors.declared ? (
                <p id="declared-error" role="alert" className="text-danger">
                  {errors.declared}
                </p>
              ) : null}
            </div>
            {message ? (
              <p role="alert" className="text-danger">
                {message}
              </p>
            ) : null}
            <Button type="submit" loading={busy}>
              {busy ? s.registering : registerStrings.submit}
            </Button>
          </form>
          <p className="flex flex-wrap gap-x-6">
            <Link to="/login" className={linkClass}>
              {s.loginTitle}
            </Link>
            <Link to="/signup" className={linkClass}>
              {s.backToChoice}
            </Link>
          </p>
        </div>
        <Art
          name="signup-parent"
          className="hidden h-auto w-full max-w-sm justify-self-center rounded-panel md:block"
        />
      </div>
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
