import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { NotFoundPage } from '../shell/pages';
import { gateState, STEPS, stepsDone, type CouncilAccess, type OnboardingStep, type PracticeDecision, type PracticeItem } from './access';
import { councilStrings as s } from './strings';

/** Shows its children only when the server says the council area is open for this person. */
export function CouncilGateView({ access, children }: { access: CouncilAccess; children: ReactNode }) {
  const state = gateState(access);
  if (state === 'open') {
    return (
      <div>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-input bg-brand px-4 py-2 text-on-brand">
          <strong>{s.stripCouncil}</strong>
          <nav aria-label={s.stripCouncil} className="flex flex-wrap gap-4">
            <Link to="/council" className="inline-flex min-h-11 items-center underline">{s.navToday}</Link>
            {/* Queue is already in the top bar and tab bar, so it is not repeated here. */}
            <Link to="/council/decisions" className="inline-flex min-h-11 items-center underline">{s.navDecisions}</Link>
            <Link to="/council/handbook" className="inline-flex min-h-11 items-center underline">{s.navHandbook}</Link>
          </nav>
          <Link to="/me" className="inline-flex min-h-11 items-center underline">
            {s.toStudent}
          </Link>
        </div>
        {!access.canAct ? (
          <p role="note" className="mb-4 rounded-input border border-border bg-surface-2 p-3">
            {s.readOnly} <Link to="/council/start">{s.startTitle}</Link>
          </p>
        ) : null}
        {children}
      </div>
    );
  }
  if (state === 'needs_authenticator') {
    return (
      <section role="alert" className="rounded-panel border border-border bg-surface p-6">
        <h1>{s.needsAuthenticatorTitle}</h1>
        <p>{s.needsAuthenticatorBody}</p>
      </section>
    );
  }
  // Not council: the page looks like any page that does not exist. Nothing says what is here.
  return <NotFoundPage />;
}

export function StartView({
  access,
  onStep,
  error,
}: {
  access: CouncilAccess;
  onStep: (step: OnboardingStep) => void | Promise<void>;
  error: boolean;
}) {
  return (
    <div className="space-y-4">
      <h1>{s.startTitle}</h1>
      <p>{s.startIntro}</p>
      <p role="status">{s.progress(stepsDone(access), STEPS.length)}</p>
      {error ? <p role="alert">{s.stepFailed}</p> : null}
      <ol className="space-y-3">
        {STEPS.map((step) => {
          const d = s.steps[step];
          const done = access.steps[step];
          return (
            <li key={step} className="rounded-input border border-border bg-surface p-4">
              <p className="font-semibold">
                {d.label} <span className="text-muted">({done ? s.done : s.notDone})</span>
              </p>
              {step === 'pledge' ? <p className="my-2">{s.pledgeText}</p> : null}
              <div className="flex flex-wrap gap-3">
                {d.link ? <Link to={d.link}>{d.linkLabel}</Link> : null}
                {d.action && !done ? (
                  <button
                    type="button"
                    onClick={() => void onStep(step)}
                    className="min-h-11 rounded-full border border-border px-4 font-semibold"
                  >
                    {d.action}
                  </button>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export function HandbookView({ onRead, done }: { onRead: () => void | Promise<void>; done: boolean }) {
  return (
    <article className="space-y-4">
      <h1>{s.handbookTitle}</h1>
      <p role="note" className="text-muted">
        {s.handbookDraft}
      </p>
      {s.handbook.map((h) => (
        <section key={h.heading}>
          <h2>{h.heading}</h2>
          <p>{h.body}</p>
        </section>
      ))}
      {!done ? (
        <button type="button" onClick={() => void onRead()} className="min-h-11 rounded-full border border-border px-4 font-semibold">
          {s.steps.handbook.action}
        </button>
      ) : null}
    </article>
  );
}

export function PracticeView({ items, onFinish, finished }: { items: PracticeItem[]; onFinish: () => void | Promise<void>; finished: boolean }) {
  const [picked, setPicked] = useState<Record<string, PracticeDecision>>({});
  const tried = Object.keys(picked).length;
  return (
    <div className="space-y-4">
      <h1>{s.practiceTitle}</h1>
      <p role="note">{s.practiceIntro}</p>
      <p role="status">{s.practiceCount(tried, items.length)}</p>
      <ul className="space-y-4">
        {items.map((it) => {
          const choice = picked[it.id];
          return (
            <li key={it.id} className="space-y-2 rounded-input border border-border bg-surface p-4">
              <h2 className="text-lg">{it.title}</h2>
              <p>{it.body}</p>
              <div className="flex flex-wrap gap-2">
                {(Object.keys(s.practiceDecisions) as PracticeDecision[]).map((d) => (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={choice === d}
                    onClick={() => setPicked((p) => ({ ...p, [it.id]: d }))}
                    className="min-h-11 rounded-full border border-border px-4"
                  >
                    {s.practiceDecisions[d]}
                  </button>
                ))}
              </div>
              {choice ? (
                <p role="status">
                  {choice === it.expected ? s.practiceRight : s.practiceDifferent} {it.explanation}
                </p>
              ) : null}
            </li>
          );
        })}
      </ul>
      {!finished && tried === items.length && items.length > 0 ? (
        <button type="button" onClick={() => void onFinish()} className="min-h-11 rounded-full bg-brand px-6 font-semibold text-on-brand">
          {s.practiceFinish}
        </button>
      ) : null}
    </div>
  );
}
