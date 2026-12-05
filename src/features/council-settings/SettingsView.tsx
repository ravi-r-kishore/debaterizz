// View and page: /council/settings. Adjustable values (slow mode, XP), the word filter and blocked
// domains. The council can add words and domains; only the Operator can remove them.
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ErrorState } from '../shell/States';
import { CouncilGate } from '../council/pages';
import { addDomain, addWord, loadDomains, loadSettings, loadWords, saveSetting, valueError, type CouncilSetting } from './settings';
import { settingsStrings as t } from './strings';

function SettingRow({ s, canAct, onSave }: { s: CouncilSetting; canAct: boolean; onSave: (key: string, v: number) => Promise<boolean> }) {
  const [text, setText] = useState(String(s.value));
  const [state, setState] = useState<'idle' | 'saved' | 'failed'>('idle');
  const n = Number(text);
  const bad = text.trim() === '' || valueError(s, n);
  const id = `setting-${s.key}`;
  return (
    <li className="rounded-card border border-border bg-surface p-4">
      <label htmlFor={id} className="block font-semibold">
        {s.label}
      </label>
      <p className="text-sm text-muted">{t.limits(s.min, s.max)}</p>
      <div className="mt-2 flex items-center gap-2">
        <input
          id={id}
          type="number"
          inputMode="numeric"
          min={s.min}
          max={s.max}
          value={text}
          disabled={!canAct}
          onChange={(e) => {
            setText(e.target.value);
            setState('idle');
          }}
          className="min-h-11 w-24 rounded-card border border-border bg-bg px-3"
        />
        <button
          type="button"
          disabled={!canAct || bad}
          onClick={async () => setState((await onSave(s.key, n)) ? 'saved' : 'failed')}
          className="min-h-11 rounded-full border border-border px-4 py-2 font-semibold"
        >
          {t.save}
        </button>
      </div>
      <p role="status" className="text-sm">
        {state === 'saved' ? t.saved : state === 'failed' ? t.failed : ''}
      </p>
    </li>
  );
}

function AddList({
  title,
  help,
  label,
  button,
  items,
  canAct,
  onAdd,
}: {
  title: string;
  help: string;
  label: string;
  button: string;
  items: string[];
  canAct: boolean;
  onAdd: (v: string) => Promise<boolean>;
}) {
  const [text, setText] = useState('');
  const [failed, setFailed] = useState(false);
  const id = `add-${title.replace(/\s+/g, '-').toLowerCase()}`;
  return (
    <section aria-labelledby={`${id}-h`} className="mt-6">
      <h2 id={`${id}-h`} className="text-lg font-semibold">
        {title}
      </h2>
      <p className="text-muted">{help}</p>
      <form
        className="mt-2 flex flex-wrap items-end gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          const ok = await onAdd(text);
          setFailed(!ok);
          if (ok) setText('');
        }}
      >
        <div>
          <label htmlFor={id} className="block text-sm">
            {label}
          </label>
          <input
            id={id}
            value={text}
            disabled={!canAct}
            onChange={(e) => setText(e.target.value)}
            className="min-h-11 rounded-card border border-border bg-bg px-3"
          />
        </div>
        <button type="submit" disabled={!canAct || text.trim() === ''} className="min-h-11 rounded-full border border-border px-4 py-2 font-semibold">
          {button}
        </button>
      </form>
      {failed ? <p role="alert">{t.failed}</p> : null}
      {items.length === 0 ? (
        <p className="mt-2 text-muted">{t.empty}</p>
      ) : (
        <ul className="mt-2 flex flex-wrap gap-2">
          {items.map((i) => (
            <li key={i} className="rounded-full border border-border px-3 py-1">
              {i}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function SettingsView({
  settings,
  words,
  domains,
  canAct,
  onSave,
  onAddWord,
  onAddDomain,
}: {
  settings: CouncilSetting[];
  words: string[];
  domains: string[];
  canAct: boolean;
  onSave: (key: string, v: number) => Promise<boolean>;
  onAddWord: (w: string) => Promise<boolean>;
  onAddDomain: (d: string) => Promise<boolean>;
}) {
  return (
    <section>
      <h1 className="text-2xl font-bold">{t.title}</h1>
      <p className="text-muted">{t.intro}</p>
      {canAct ? null : <p role="note">{t.readOnly}</p>}
      <ul className="mt-4 grid gap-3 sm:grid-cols-2">
        {settings.map((s) => (
          <SettingRow key={s.key} s={s} canAct={canAct} onSave={onSave} />
        ))}
      </ul>
      <AddList title={t.filterTitle} help={t.filterHelp} label={t.wordLabel} button={t.wordAdd} items={words} canAct={canAct} onAdd={onAddWord} />
      <AddList title={t.domainTitle} help={t.domainHelp} label={t.domainLabel} button={t.domainAdd} items={domains} canAct={canAct} onAdd={onAddDomain} />
      <p className="mt-6 text-sm text-muted">{t.elsewhere}</p>
    </section>
  );
}

const attempt = async (f: () => Promise<void>) => {
  try {
    await f();
    return true;
  } catch {
    return false;
  }
};

function SettingsBody({ canAct }: { canAct: boolean }) {
  const client = useQueryClient();
  const s = useQuery({ queryKey: ['council-settings'], queryFn: loadSettings, retry: false });
  const w = useQuery({ queryKey: ['council-words'], queryFn: loadWords, retry: false });
  const d = useQuery({ queryKey: ['council-domains'], queryFn: loadDomains, retry: false });
  if (s.isError || w.isError || d.isError) return <ErrorState onRetry={() => void Promise.all([s.refetch(), w.refetch(), d.refetch()])} />;
  if (!s.data || !w.data || !d.data) return null;
  const refresh = (k: string) => client.invalidateQueries({ queryKey: [k] });
  return (
    <SettingsView
      settings={s.data}
      words={w.data}
      domains={d.data}
      canAct={canAct}
      onSave={async (key, v) => {
        const ok = await attempt(() => saveSetting(key, v));
        await refresh('council-settings');
        return ok;
      }}
      onAddWord={async (x) => {
        const ok = await attempt(() => addWord(x));
        await refresh('council-words');
        return ok;
      }}
      onAddDomain={async (x) => {
        const ok = await attempt(() => addDomain(x));
        await refresh('council-domains');
        return ok;
      }}
    />
  );
}

export function CouncilSettingsPage() {
  return <CouncilGate>{(canAct) => <SettingsBody canAct={canAct} />}</CouncilGate>;
}
