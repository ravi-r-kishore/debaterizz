// View: parents' data requests (access, correction, withdrawal, erasure) with their 30-day due dates.
import { useState } from 'react';
import { Button, Card, Field } from '../../components/ui';
import type { RequestRow } from './api';
import { requestStrings as s } from './strings';

export interface RequestActions {
  onOpen: (a: { kind: string; parent: string; child: string | null; identity: string; note: string }) => Promise<boolean>;
  onAcknowledge: (id: number) => Promise<boolean>;
  onClose: (id: number, outcome: 'done' | 'refused', note: string) => Promise<boolean>;
  onExport: (id: number) => Promise<boolean>;
  onWithdraw: (id: number) => Promise<boolean>;
  onErase: (id: number) => Promise<boolean>;
  onCorrect: (id: number, school: string, reason: string) => Promise<boolean>;
}

function RequestItem({ r, a }: { r: RequestRow; a: RequestActions }) {
  const [note, setNote] = useState('');
  const [lock, setLock] = useState('');
  const [school, setSchool] = useState('');
  const [reason, setReason] = useState('');
  const [msg, setMsg] = useState<{ kind: 'alert' | 'status'; text: string } | null>(null);
  const isOpen = r.status === 'open' || r.status === 'acknowledged';

  const run = async (fn: () => Promise<boolean>, ok: string) =>
    setMsg((await fn()) ? (ok ? { kind: 'status', text: ok } : null) : { kind: 'alert', text: s.failed });
  const close = (outcome: 'done' | 'refused') =>
    note.trim().length < 10
      ? setMsg({ kind: 'alert', text: s.needNote })
      : void run(() => a.onClose(r.id, outcome, note.trim()), '');

  return (
    <li>
      <Card className="space-y-3">
        <h2 className="text-lg">
          #{r.id} {s.kinds[r.kind] ?? r.kind}
        </h2>
        <p className="flex flex-wrap gap-x-4 text-muted">
          <span>{s.statusWords[r.status] ?? r.status}</span>
          {isOpen ? <span>{s.daysLeft(r.days_left)}</span> : null}
          {isOpen && r.overdue ? <strong className="text-danger">{s.overdue}</strong> : null}
          <span>{s.identity[r.identity_check] ?? r.identity_check}</span>
        </p>
        {r.note ? <p>{r.note}</p> : null}
        {isOpen ? (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {r.status === 'open' ? (
                <Button variant="secondary" onClick={() => void run(() => a.onAcknowledge(r.id), '')}>
                  {s.acknowledge}
                </Button>
              ) : null}
              {r.kind === 'access' ? (
                <Button variant="secondary" onClick={() => void run(() => a.onExport(r.id), s.exported)}>
                  {s.exportData}
                </Button>
              ) : null}
              {r.kind === 'erasure' ? (
                <Button variant="secondary" onClick={() => void run(() => a.onErase(r.id), s.eraseWaiting)}>
                  {s.erase}
                </Button>
              ) : null}
            </div>
            {r.kind === 'withdraw_consent' ? (
              <div className="space-y-2">
                <Field label={s.typeConfirm} value={lock} onChange={(e) => setLock(e.target.value)} />
                <Button
                  variant="secondary"
                  onClick={() => (lock === 'LOCK' ? void run(() => a.onWithdraw(r.id), '') : undefined)}
                >
                  {s.withdraw}
                </Button>
              </div>
            ) : null}
            {r.kind === 'correction' ? (
              <div className="space-y-2">
                <Field label={s.school} value={school} onChange={(e) => setSchool(e.target.value)} maxLength={80} />
                <Field label={s.correctReason} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />
                <Button variant="secondary" onClick={() => void run(() => a.onCorrect(r.id, school, reason), '')}>
                  {s.correct}
                </Button>
              </div>
            ) : null}
            <Field label={s.outcomeNote} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => close('done')}>{s.closeDone}</Button>
              <Button variant="secondary" onClick={() => close('refused')}>
                {s.closeRefused}
              </Button>
            </div>
          </div>
        ) : null}
        {msg ? <p role={msg.kind}>{msg.text}</p> : null}
      </Card>
    </li>
  );
}

function OpenForm({ onOpen }: { onOpen: RequestActions['onOpen'] }) {
  const [kind, setKind] = useState('access');
  const [parent, setParent] = useState('');
  const [child, setChild] = useState('');
  const [identity, setIdentity] = useState('registered_email');
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState<{ kind: 'alert' | 'status'; text: string } | null>(null);
  const submit = async () => {
    if (!parent.trim() || (kind !== 'complaint' && !child.trim())) {
      setMsg({ kind: 'alert', text: s.open.needIds });
      return;
    }
    const ok = await onOpen({ kind, parent: parent.trim(), child: child.trim() || null, identity, note });
    setMsg(ok ? { kind: 'status', text: s.open.saved } : { kind: 'alert', text: s.failed });
  };
  return (
    <Card className="space-y-3">
      <h2 className="text-lg">{s.open.title}</h2>
      <label className="block">
        {s.open.kind}
        <select className="block min-h-11 w-full" value={kind} onChange={(e) => setKind(e.target.value)}>
          {Object.entries(s.kinds).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
      <Field label={s.open.parent} value={parent} onChange={(e) => setParent(e.target.value)} />
      <Field label={s.open.child} value={child} onChange={(e) => setChild(e.target.value)} />
      <label className="block">
        {s.open.identity}
        <select className="block min-h-11 w-full" value={identity} onChange={(e) => setIdentity(e.target.value)}>
          {Object.entries(s.identity).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
      <Field label={s.open.note} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
      <Button onClick={() => void submit()}>{s.open.submit}</Button>
      {msg ? <p role={msg.kind}>{msg.text}</p> : null}
    </Card>
  );
}

export function DataRequests({ rows, ...a }: { rows: RequestRow[] } & RequestActions) {
  return (
    <div className="space-y-6">
      <h1>{s.title}</h1>
      <p className="text-muted">{s.intro}</p>
      {rows.length === 0 ? (
        <p className="text-muted">{s.empty}</p>
      ) : (
        <ul className="space-y-4">
          {rows.map((r) => (
            <RequestItem key={r.id} r={r} a={a} />
          ))}
        </ul>
      )}
      <OpenForm onOpen={a.onOpen} />
    </div>
  );
}
