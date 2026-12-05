// View: the Operator's account tools: search with a reason, lock and unlock, and two-adult requests.
import { useState } from 'react';
import { Button, Card, Field } from '../../components/ui';
import type { AccountHit, AccountPageData, PendingAction, RequestArgs } from './api';
import { accountStrings as s } from './strings';

export interface AccountActions {
  onSearch: (query: string, reason: string) => Promise<AccountHit[] | null>;
  onOpenPage: (id: string, reason: string) => Promise<AccountPageData | null>;
  onLock: (id: string, reason: string, until: string | null) => Promise<boolean>;
  onUnlock: (id: string, reason: string) => Promise<boolean>;
  onRequest: (a: RequestArgs) => Promise<boolean>;
  onAppeal: (id: string, note: string) => Promise<boolean>;
  onConfirm: (id: number) => Promise<boolean>;
  onCancel: (id: number) => Promise<boolean>;
  pending: PendingAction[];
}

type Msg = { kind: 'alert' | 'status'; text: string } | null;
const enough = (t: string) => t.trim().length >= 10;
const fmt = (d: string | null) => (d ? new Date(d).toLocaleDateString('en-IN') : s.never);

function AccountView({ p, a }: { p: AccountPageData; a: AccountActions }) {
  const [why, setWhy] = useState('');
  const [until, setUntil] = useState('');
  const [basis, setBasis] = useState<'parent_request' | 'legal_requirement'>('parent_request');
  const [msg, setMsg] = useState<Msg>(null);
  const run = async (fn: () => Promise<boolean>, ok: string) => {
    if (!enough(why)) return setMsg({ kind: 'alert', text: s.needActionReason });
    setMsg((await fn()) ? { kind: 'status', text: ok } : { kind: 'alert', text: s.failed });
  };
  const reason = why.trim();
  const canAct = p.role === 'student' || p.role === 'mentor';
  return (
    <Card className="space-y-4">
      <h2>{p.display_name}</h2>
      <dl className="grid gap-1 sm:grid-cols-2">
        <dt className="text-muted">{s.role}</dt>
        <dd>{p.role}</dd>
        <dt className="text-muted">{s.status}</dt>
        <dd>{p.status}</dd>
        <dt className="text-muted">{s.lastActive}</dt>
        <dd>{fmt(p.last_active_at)}</dd>
      </dl>
      {p.lock ? (
        <p>
          <strong>{s.locked}.</strong> {s.lockedWhy(p.lock.reason)}
        </p>
      ) : null}
      {p.removal ? (
        <p>
          <strong>{s.removal}.</strong> {fmt(p.removal.delete_after)}
        </p>
      ) : null}
      <h3 className="text-base">{s.consents}</h3>
      <ul>
        {p.consents.map((c, i) => (
          <li key={i}>{s.consentLine(c.version, fmt(c.given_at), c.revoked_at ? fmt(c.revoked_at) : null)}</li>
        ))}
      </ul>
      <h3 className="text-base">{s.events}</h3>
      <ul>
        {p.events.map((e, i) => (
          <li key={i}>
            {fmt(e.at)}: {e.kind}
            {e.reason ? ` (${e.reason})` : ''}
          </li>
        ))}
      </ul>
      <h3 className="text-base">{s.actions}</h3>
      <Field label={s.actionReason} value={why} onChange={(e) => setWhy(e.target.value)} maxLength={300} />
      {canAct ? (
        <div className="space-y-3">
          <Field label={s.until} type="date" value={until} onChange={(e) => setUntil(e.target.value)} />
          <div className="flex flex-wrap gap-2">
            {p.lock ? (
              <Button variant="secondary" onClick={() => void run(() => a.onUnlock(p.id, reason), s.done)}>
                {s.unlock}
              </Button>
            ) : (
              <Button variant="secondary" onClick={() => void run(() => a.onLock(p.id, reason, until || null), s.done)}>
                {s.lock}
              </Button>
            )}
            <Button
              variant="secondary"
              onClick={() =>
                void run(() => a.onRequest({ kind: 'remove_account', subject: p.id, reason, basis: null }), s.waitingSecond)
              }
            >
              {s.askRemove}
            </Button>
          </div>
          <label className="block">
            {s.basis}
            <select
              className="block min-h-11 w-full"
              value={basis}
              onChange={(e) => setBasis(e.target.value as typeof basis)}
            >
              <option value="parent_request">{s.basisParent}</option>
              <option value="legal_requirement">{s.basisLaw}</option>
            </select>
          </label>
          <Button
            variant="secondary"
            onClick={() => void run(() => a.onRequest({ kind: 'delete_account', subject: p.id, reason, basis }), s.waitingSecond)}
          >
            {s.askDelete}
          </Button>
        </div>
      ) : null}
      <Button variant="secondary" onClick={() => void run(() => a.onAppeal(p.id, reason), s.done)}>
        {s.appeal}
      </Button>
      {msg ? <p role={msg.kind}>{msg.text}</p> : null}
    </Card>
  );
}

function Pending({ rows, a }: { rows: PendingAction[]; a: AccountActions }) {
  const [msg, setMsg] = useState('');
  const go = async (fn: () => Promise<boolean>) => setMsg((await fn()) ? '' : s.failed);
  return (
    <Card role="region" aria-labelledby="pending-title" className="space-y-3">
      <h2 id="pending-title">{s.pendingTitle}</h2>
      {rows.length === 0 ? <p className="text-muted">{s.pendingNone}</p> : null}
      <ul className="space-y-3">
        {rows.map((r) => (
          <li key={r.id} className="space-y-1">
            <p>
              <strong>{s.kinds[r.kind] ?? r.kind}</strong>: {r.subject_name ?? r.subject}. {r.reason}
            </p>
            {r.mine ? <p className="text-muted">{s.yourRequest}</p> : null}
            <div className="flex flex-wrap gap-2">
              <Button disabled={r.mine} onClick={() => void go(() => a.onConfirm(r.id))}>
                {s.confirm}
              </Button>
              <Button variant="secondary" onClick={() => void go(() => a.onCancel(r.id))}>
                {s.cancel}
              </Button>
            </div>
          </li>
        ))}
      </ul>
      {msg ? <p role="alert">{msg}</p> : null}
    </Card>
  );
}

export function Accounts(a: AccountActions) {
  const [query, setQuery] = useState('');
  const [reason, setReason] = useState('');
  const [hits, setHits] = useState<AccountHit[] | null>(null);
  const [page, setPage] = useState<AccountPageData | null>(null);
  const [err, setErr] = useState('');

  const search = async () => {
    setPage(null);
    if (!enough(reason)) return setErr(s.needReason);
    if (query.trim().length < 2) return setErr(s.needQuery);
    const r = await a.onSearch(query.trim(), reason.trim());
    setErr(r ? '' : s.failed);
    setHits(r);
  };
  const open = async (id: string) => {
    const p = await a.onOpenPage(id, reason.trim());
    setErr(p ? '' : s.failed);
    setPage(p);
  };

  return (
    <div className="space-y-6">
      <h1>{s.title}</h1>
      <p className="text-muted">{s.intro}</p>
      <Pending rows={a.pending} a={a} />
      <Card className="space-y-3">
        <Field label={s.query} value={query} onChange={(e) => setQuery(e.target.value)} />
        <Field label={s.reason} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />
        <Button onClick={() => void search()}>{s.search}</Button>
        {err ? <p role="alert">{err}</p> : null}
      </Card>
      {hits ? (
        hits.length === 0 ? (
          <p className="text-muted">{s.noResults}</p>
        ) : (
          <ul aria-label={s.results} className="space-y-2">
            {hits.map((h) => (
              <li key={h.id}>
                <Button variant="secondary" onClick={() => void open(h.id)}>
                  {h.display_name} ({h.role}, {h.status}
                  {h.grade ? `, ${s.gradeWord(h.grade)}` : ''})
                </Button>
              </li>
            ))}
          </ul>
        )
      ) : null}
      {page ? <AccountView p={page} a={a} /> : null}
    </div>
  );
}
