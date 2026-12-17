// Page: /parent/add-child. A registered parent adds a child: name, grade, optional school, username
// and password. After that the parent gives consent on /parent, then the council checks the family.
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getSupabase } from '../../lib/supabase';
import { Button, Card, inputLook } from '../../components/ui';
import { Art } from '../../components/art/Art';
import { Field } from '../auth/Field';
import { addChild, GRADES, validateChild, type ChildErrors, type ChildForm } from './addChild';
import { addChildStrings as s } from './strings';

const empty: ChildForm = { displayName: '', grade: null, school: '', username: '', password: '' };
const buttonLink = 'inline-flex min-h-11 items-center rounded-full px-6 font-semibold';

export function AddChildPage({ db }: { db?: Pick<SupabaseClient, 'functions'> }) {
  const [form, setForm] = useState<ChildForm>(empty);
  const [errors, setErrors] = useState<ChildErrors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [added, setAdded] = useState<string | null>(null);
  const set = (k: keyof ChildForm) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const found = validateChild(form);
    setErrors(found);
    setFailure(null);
    if (Object.keys(found).length) return;
    setBusy(true);
    const r = await addChild(db ?? getSupabase(), form);
    setBusy(false);
    if (r.ok) {
      setAdded(form.displayName.trim());
      setForm(empty);
    } else {
      setFailure(s.results[r.reason]);
    }
  }

  if (added) {
    return (
      <div className="mx-auto max-w-reading space-y-6">
        <Card role="status" className="space-y-4 p-6">
          <h1 className="text-3xl">{s.doneTitle(added)}</h1>
          <ol className="list-decimal space-y-2 pl-6">
            {s.doneSteps.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ol>
          <div className="flex flex-wrap gap-3">
            <Link to="/parent" className={`${buttonLink} bg-brand text-on-brand shadow-glow`}>
              {s.giveConsent}
            </Link>
            <Button variant="secondary" onClick={() => setAdded(null)}>
              {s.addAnother}
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="grid items-start gap-8 md:grid-cols-[3fr_2fr]">
      <div className="space-y-4">
        <h1>{s.title}</h1>
        <p className="text-muted">{s.intro}</p>
        <form onSubmit={onSubmit} noValidate className="space-y-4">
          <Field id="child-name" label={s.name} hint={s.nameHint} value={form.displayName} onChange={set('displayName')} error={errors.displayName} autoComplete="off" />
          <div className="space-y-1">
            <label htmlFor="child-grade" className="block font-medium">
              {s.grade}
            </label>
            <select
              id="child-grade"
              className={inputLook}
              value={form.grade ?? ''}
              aria-invalid={errors.grade ? true : undefined}
              aria-describedby={errors.grade ? 'child-grade-error' : undefined}
              onChange={(e) => setForm((f) => ({ ...f, grade: e.target.value ? Number(e.target.value) : null }))}
            >
              <option value="">{s.gradeChoose}</option>
              {GRADES.map((g) => (
                <option key={g} value={g}>
                  {s.gradeOption(g)}
                </option>
              ))}
            </select>
            {errors.grade ? (
              <p id="child-grade-error" role="alert" className="text-danger">
                {errors.grade}
              </p>
            ) : null}
          </div>
          <Field id="child-school" label={s.school} hint={s.schoolHint} value={form.school} onChange={set('school')} error={errors.school} autoComplete="off" />
          <Field id="child-username" label={s.username} hint={s.usernameHint} value={form.username} onChange={set('username')} error={errors.username} autoComplete="off" />
          <Field id="child-password" label={s.password} hint={s.passwordHint} type="password" value={form.password} onChange={set('password')} error={errors.password} autoComplete="new-password" />
          {failure ? (
            <p role="alert" className="text-danger">
              {failure}
            </p>
          ) : null}
          <div className="flex flex-wrap items-center gap-4">
            <Button type="submit" loading={busy}>
              {busy ? s.submitting : s.submit}
            </Button>
            <Link to="/parent" className="inline-flex min-h-11 items-center font-semibold text-brand-text underline">
              {s.back}
            </Link>
          </div>
        </form>
      </div>
      <Art name="signup-parent" className="hidden h-auto w-full max-w-sm justify-self-center rounded-panel md:block" />
    </div>
  );
}
