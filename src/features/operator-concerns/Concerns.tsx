// View: serious concerns (escalations, incident records) and the emergency contact sheet.
import { useState } from 'react';
import { Button, Card, Field } from '../../components/ui';
import type { Contact, Escalation, Incident } from './api';
import { concernStrings as s } from './strings';

export interface ConcernActions {
  escalations: Escalation[];
  contacts: Contact[];
  maintenanceOn: boolean;
  onOpen: (source: string, id: string) => Promise<Incident | null>;
  onEntry: (id: number, kind: string, note: string) => Promise<boolean>;
  onLevel: (id: number, level: number) => Promise<boolean>;
  onClose: (id: number, outcome: string, review: string) => Promise<boolean>;
  onContact: (kind: string, label: string, value: string) => Promise<boolean>;
  onMaintenance: (on: boolean, reason: string) => Promise<boolean>;
}

type Msg = { kind: 'alert' | 'status'; text: string } | null;
const enough = (t: string) => t.trim().length >= 10;

function IncidentView({ inc, a }: { inc: Incident; a: ConcernActions }) {
  const [kind, setKind] = useState('note');
  const [note, setNote] = useState('');
  const [outcome, setOutcome] = useState('');
  const [review, setReview] = useState('');
  const [msg, setMsg] = useState<Msg>(null);
  const open = inc.status === 'open';
  const run = async (fn: () => Promise<boolean>, ok: string) =>
    setMsg((await fn()) ? { kind: 'status', text: ok } : { kind: 'alert', text: s.failed });
  const close = () => {
    if (!enough(outcome)) return setMsg({ kind: 'alert', text: s.needOutcome });
    if (inc.level === 3 && !enough(review)) return setMsg({ kind: 'alert', text: s.needReview });
    void run(() => a.onClose(inc.id, outcome.trim(), review.trim()), s.closedDone);
  };
  return (
    <Card className="space-y-4">
      <h2>{`${s.level} ${inc.level}: ${inc.source} ${inc.ref ?? inc.id}`}</h2>
      <h3>{s.copy}</h3>
      <p className="whitespace-pre-wrap">{inc.content_copy}</p>
      <h3>{s.timeline}</h3>
      <ol className="space-y-1">
        {inc.timeline.map((e, i) => (
          <li key={i}>
            {new Date(e.at).toLocaleString('en-IN')}: {s.kinds[e.kind] ?? e.kind}
            {e.note ? `. ${e.note}` : ''}
            {e.by ? ` (${e.by})` : ''}
          </li>
        ))}
      </ol>
      {open ? (
        <>
          <div className="space-y-2">
            <h3>{s.addEntry}</h3>
            <label className="block">
              {s.entryKind}
              <select className="block" value={kind} onChange={(e) => setKind(e.target.value)}>
                {Object.entries(s.kinds).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <Field label={s.entryNote} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
            <Button
              variant="secondary"
              onClick={() =>
                note.trim() ? void run(() => a.onEntry(inc.id, kind, note.trim()), s.saved) : setMsg({ kind: 'alert', text: s.needNote })
              }
            >
              {s.add}
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            {[1, 2, 3].map((l) => (
              <Button key={l} variant="secondary" disabled={l === inc.level} onClick={() => void run(() => a.onLevel(inc.id, l), s.saved)}>
                {`${s.setLevel}: ${l}`}
              </Button>
            ))}
          </div>
          <div className="space-y-2">
            <Field label={s.outcome} value={outcome} onChange={(e) => setOutcome(e.target.value)} maxLength={500} />
            {inc.level === 3 ? <Field label={s.review} value={review} onChange={(e) => setReview(e.target.value)} maxLength={500} /> : null}
            <Button onClick={close}>{s.close}</Button>
          </div>
        </>
      ) : null}
      {msg ? <p role={msg.kind}>{msg.text}</p> : null}
    </Card>
  );
}

function ContactRow({ c, a }: { c: Contact; a: ConcernActions }) {
  const [value, setValue] = useState(c.value);
  const [msg, setMsg] = useState('');
  return (
    <li className="space-y-1">
      <Field label={c.label} value={value} onChange={(e) => setValue(e.target.value)} maxLength={120} />
      <Button
        variant="secondary"
        aria-label={`${s.save} ${c.label}`}
        onClick={() => void a.onContact(c.kind, c.label, value).then((ok) => setMsg(ok ? s.saved : s.failed))}
      >
        {s.save}
      </Button>
      {msg ? <span role="status"> {msg}</span> : null}
    </li>
  );
}

function Maintenance({ a }: { a: ConcernActions }) {
  const [why, setWhy] = useState('');
  const [msg, setMsg] = useState<Msg>(null);
  const flip = async () => {
    if (!enough(why)) return setMsg({ kind: 'alert', text: s.needReason });
    const ok = await a.onMaintenance(!a.maintenanceOn, why.trim());
    setMsg(ok ? { kind: 'status', text: s.saved } : { kind: 'alert', text: s.failed });
  };
  return (
    <Card className="space-y-3">
      <h2>{s.maintTitle}</h2>
      <p className="text-muted">{s.maintIntro}</p>
      <p>
        <strong>{a.maintenanceOn ? s.maintStateOn : s.maintStateOff}</strong>
      </p>
      <Field label={s.maintReason} value={why} onChange={(e) => setWhy(e.target.value)} maxLength={300} />
      <Button onClick={() => void flip()}>{a.maintenanceOn ? s.maintOff : s.maintOn}</Button>
      {msg ? <p role={msg.kind}>{msg.text}</p> : null}
    </Card>
  );
}

export function Concerns(a: ConcernActions) {
  const [inc, setInc] = useState<Incident | null>(null);
  const [err, setErr] = useState('');
  const open = async (source: string, id: string) => {
    const r = await a.onOpen(source, id);
    setErr(r ? '' : s.failed);
    setInc(r);
  };
  return (
    <div className="space-y-6">
      <h1>{s.title}</h1>
      <p className="text-muted">{s.intro}</p>
      <Card className="space-y-3">
        <h2>{s.listTitle}</h2>
        {a.escalations.length === 0 ? <p className="text-muted">{s.none}</p> : null}
        <ul className="space-y-2">
          {a.escalations.map((e) => (
            <li key={`${e.status}-${e.id}`}>
              {e.status === 'incident' ? (
                <Button variant="secondary" onClick={() => void open(e.source, e.id)}>
                  {s.itemLine(e.level, e.source, e.id, e.age_hours)}
                </Button>
              ) : (
                <span>{s.itemLine(e.level, e.source, e.id, e.age_hours)}</span>
              )}
            </li>
          ))}
        </ul>
        {err ? <p role="alert">{err}</p> : null}
      </Card>
      {inc ? <IncidentView key={inc.id} inc={inc} a={a} /> : null}
      <Card className="space-y-3">
        <h2>{s.contactTitle}</h2>
        <p className="text-muted">{s.contactIntro}</p>
        <ul className="space-y-3">
          {a.contacts.map((c) => (
            <ContactRow key={c.kind} c={c} a={a} />
          ))}
        </ul>
      </Card>
      <Maintenance a={a} />
      <Card className="space-y-2">
        <h2>{s.breachTitle}</h2>
        <ol className="list-decimal pl-5">
          {s.breachSteps.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ol>
      </Card>
    </div>
  );
}
