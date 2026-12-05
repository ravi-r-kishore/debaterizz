// View: the council's form to schedule a debate.
import { useState } from 'react';
import { checkForm, type DebateForm } from './schedule';
import { strings as s } from './strings';

export interface MotionOption {
  id: string;
  text: string;
}

export interface ScheduleFormProps {
  motions: MotionOption[];
  message: string | null;
  busy: boolean;
  onSubmit: (f: DebateForm) => void;
}

export function ScheduleForm({ motions, message, busy, onSubmit }: ScheduleFormProps) {
  const [motionId, setMotionId] = useState(motions[0]?.id ?? '');
  const [preset, setPreset] = useState('standard');
  const [whenIst, setWhenIst] = useState('');
  const [judges, setJudges] = useState(2);
  const [local, setLocal] = useState<string | null>(null);
  if (motions.length === 0) return <p>{s.noTopics}</p>;
  const field = 'min-h-11 w-full rounded-lg border border-border bg-surface px-3';
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const f: DebateForm = { motionId: motionId || (motions[0]?.id ?? ''), preset, whenIst, judges };
    const bad = checkForm(f);
    if (bad) {
      setLocal(s.results[bad]);
      return;
    }
    setLocal(null);
    onSubmit(f);
  };
  const shown = local ?? message;
  return (
    <form onSubmit={submit} className="space-y-4">
      <label className="block space-y-1">
        <span className="font-semibold">{s.labels.motion}</span>
        <select className={field} value={motionId} onChange={(e) => setMotionId(e.target.value)}>
          {motions.map((m) => (
            <option key={m.id} value={m.id}>{m.text}</option>
          ))}
        </select>
      </label>
      <label className="block space-y-1">
        <span className="font-semibold">{s.labels.preset}</span>
        <select className={field} value={preset} onChange={(e) => setPreset(e.target.value)}>
          <option value="standard">{s.presets.standard}</option>
          <option value="short">{s.presets.short}</option>
        </select>
      </label>
      <label className="block space-y-1">
        <span className="font-semibold">{s.labels.when}</span>
        <input type="datetime-local" className={field} value={whenIst} onChange={(e) => setWhenIst(e.target.value)} />
      </label>
      <label className="block space-y-1">
        <span className="font-semibold">{s.labels.judges}</span>
        <input type="number" min={1} max={5} className={field} value={judges} onChange={(e) => setJudges(Number(e.target.value))} />
      </label>
      {shown ? <p role={local ? 'alert' : 'status'}>{shown}</p> : null}
      <button type="submit" disabled={busy} className="min-h-11 rounded-full border border-border bg-surface px-5 font-semibold disabled:opacity-50">
        {s.submit}
      </button>
    </form>
  );
}
