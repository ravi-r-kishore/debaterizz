// View: every setting with its allowed range, and word filter and blocked domain removals.
import { useState } from 'react';
import { Button, Card } from '../../components/ui';
import type { FilterRow, SettingRow } from './api';
import { settingsStrings as s } from './strings';

export interface SettingsActions {
  settings: SettingRow[];
  filters: FilterRow[];
  onSave: (key: string, value: number, reason: string) => Promise<boolean>;
  onRemoveFilter: (kind: string, value: string, reason: string) => Promise<boolean>;
}

const enough = (r: string) => r.trim().length >= 5;

export function OperatorSettings(a: SettingsActions) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ kind: 'alert' | 'status'; text: string } | null>(null);
  const finish = (ok: boolean) => setMsg(ok ? { kind: 'status', text: s.done } : { kind: 'alert', text: s.failed });

  const save = async (r: SettingRow) => {
    const raw = (values[r.key] ?? String(r.value)).trim();
    const reason = reasons[r.key] ?? '';
    const n = Number(raw);
    if (!/^-?\d{1,6}$/.test(raw) || n < r.min_val || n > r.max_val) {
      setMsg({ kind: 'alert', text: s.outOfRange(r.min_val, r.max_val) });
      return;
    }
    if (!enough(reason)) {
      setMsg({ kind: 'alert', text: s.needReason });
      return;
    }
    finish(await a.onSave(r.key, n, reason.trim()));
  };
  const remove = async (f: FilterRow) => {
    const reason = reasons[`f:${f.value}`] ?? '';
    if (!enough(reason)) {
      setMsg({ kind: 'alert', text: s.needReason });
      return;
    }
    finish(await a.onRemoveFilter(f.kind, f.value, reason.trim()));
  };

  return (
    <div className="space-y-6">
      <h1>{s.title}</h1>
      <p className="text-muted">{s.intro}</p>
      {msg ? <p role={msg.kind}>{msg.text}</p> : null}
      <Card className="space-y-4">
        <h2>{s.settingsTitle}</h2>
        {a.settings.length === 0 ? <p className="text-muted">{s.none}</p> : null}
        <ul className="space-y-5">
          {a.settings.map((r) => (
            <li key={r.key} className="space-y-2">
              <p>{r.label}</p>
              <p className="text-muted">{s.range(r.min_val, r.max_val, r.default_val)}</p>
              <p className="text-muted">{s.lastChange(r.changed_by_name)}</p>
              <label className="block">
                <span className="block">{s.valueLabel(r.label)}</span>
                <input
                  inputMode="numeric"
                  value={values[r.key] ?? String(r.value)}
                  onChange={(e) => setValues({ ...values, [r.key]: e.target.value })}
                />
              </label>
              <label className="block">
                <span className="block">{s.reasonLabel(r.label)}</span>
                <input maxLength={300} value={reasons[r.key] ?? ''} onChange={(e) => setReasons({ ...reasons, [r.key]: e.target.value })} />
              </label>
              <Button onClick={() => void save(r)}>{s.save(r.label)}</Button>
            </li>
          ))}
        </ul>
      </Card>
      <Card className="space-y-4">
        <h2>{s.filtersTitle}</h2>
        <p className="text-muted">{s.filtersIntro}</p>
        {a.filters.length === 0 ? <p className="text-muted">{s.none}</p> : null}
        <ul className="space-y-4">
          {a.filters.map((f) => (
            <li key={`${f.kind}:${f.value}`} className="space-y-2">
              <p>
                {f.kind === 'word' ? s.kindWord : s.kindDomain}: <strong>{f.value}</strong>
              </p>
              <label className="block">
                <span className="block">{s.filterReasonLabel(f.value)}</span>
                <input maxLength={300} value={reasons[`f:${f.value}`] ?? ''} onChange={(e) => setReasons({ ...reasons, [`f:${f.value}`]: e.target.value })} />
              </label>
              <Button variant="secondary" onClick={() => void remove(f)}>
                {s.removeFilter(f.value)}
              </Button>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
