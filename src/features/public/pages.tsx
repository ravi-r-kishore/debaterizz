import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { getSupabase } from '../../lib/supabase';
import { Markdown, headingsOf } from './markdown';
import { publicStrings as s } from './strings';
import { sendContact, validateContact, type ContactErrors } from './contact';
import termsMd from '../../../docs/legal/terms.md?raw';
import privacyMd from '../../../docs/legal/privacy-notice.md?raw';
import conductMd from '../../../docs/legal/code-of-conduct.md?raw';

export function AboutPage() {
  return (
    <div className="mx-auto max-w-reading space-y-3">
      <h1>{s.about.title}</h1>
      {s.about.body.map((t) => (
        <p key={t}>{t}</p>
      ))}
    </div>
  );
}

export function HowItWorksPage() {
  return (
    <div className="mx-auto max-w-reading space-y-3">
      <h1>{s.howItWorks.title}</h1>
      <ol className="list-decimal space-y-2 pl-6">
        {s.howItWorks.steps.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ol>
    </div>
  );
}

export function HelpPage() {
  return (
    <div className="mx-auto max-w-reading space-y-4">
      <h1>{s.help.title}</h1>
      <p>{s.help.childline}</p>
      <h2>{s.help.reportTitle}</h2>
      <p>{s.help.reportBody}</p>
      <Link to="/contact">{s.help.contactLink}</Link>
    </div>
  );
}

export function ContactPage() {
  const c = s.contact;
  const [values, setValues] = useState({ name: '', replyTo: '', message: '' });
  const [errors, setErrors] = useState<ContactErrors>({});
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [formError, setFormError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const found = validateContact(values);
    setErrors(found);
    if (Object.keys(found).length) return;
    setStatus('sending');
    const err = await sendContact(getSupabase(), values);
    setFormError(err);
    setStatus(err ? 'idle' : 'sent');
  }

  if (status === 'sent') {
    return (
      <div>
        <h1>{c.title}</h1>
        <p role="status">{c.sent}</p>
      </div>
    );
  }

  const field = (key: keyof typeof values, label: string, area = false) => {
    const id = `contact-${key}`;
    const err = errors[key];
    const common = {
      id,
      value: values[key],
      'aria-invalid': err ? true : undefined,
      'aria-describedby': err ? `${id}-error` : undefined,
      onChange: (ev: { target: { value: string } }) =>
        setValues({ ...values, [key]: ev.target.value }),
    };
    return (
      <div className="space-y-1">
        <label htmlFor={id}>{label}</label>
        {area ? (
          <textarea rows={6} maxLength={2000} {...common} />
        ) : (
          <input type={key === 'replyTo' ? 'email' : 'text'} {...common} />
        )}
        {err && (
          <p id={`${id}-error`} role="alert" className="text-danger">
            {err}
          </p>
        )}
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-reading space-y-4">
      <h1>{c.title}</h1>
      <p className="text-muted">{c.intro}</p>
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {field('name', c.name)}
        {field('replyTo', c.replyTo)}
        {field('message', c.message, true)}
        {formError && (
          <p role="alert" className="text-danger">
            {formError}
          </p>
        )}
        <button type="submit" disabled={status === 'sending'}>
          {status === 'sending' ? c.sending : c.send}
        </button>
      </form>
    </div>
  );
}

function LegalPage({ title, source }: { title: string; source: string }) {
  return (
    <div className="mx-auto max-w-reading space-y-4">
      <h1>{title}</h1>
      <p role="note" className="rounded-card border border-current p-3 font-bold">
        {s.legal.draftBanner}
      </p>
      <p className="text-muted">
        {s.legal.lastUpdated}: {s.legal.draftDate}
      </p>
      <nav
        aria-label={s.legal.tocLabel}
        className="rounded-card border border-border bg-surface-2 p-4"
      >
        <p className="font-semibold">{s.legal.tocLabel}</p>
        <ul className="mt-2 list-disc space-y-1 pl-6">
          {headingsOf(source).map((h) => (
            <li key={h.id}>
              <a
                href={`#${h.id}`}
                className="inline-flex min-h-11 items-center text-brand underline"
              >
                {h.text}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <Markdown source={source} />
    </div>
  );
}

export const TermsPage = () => <LegalPage title="Terms of use" source={termsMd} />;
export const PrivacyPage = () => <LegalPage title="Privacy notice" source={privacyMd} />;
export const ConductPage = () => <LegalPage title="Code of Conduct" source={conductMd} />;
