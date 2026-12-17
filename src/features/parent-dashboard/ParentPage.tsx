import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getSupabase } from '../../lib/supabase';
import { Card, EmptyState } from '../../components/ui';
import { ErrorState } from '../shell/States';
import { defaultScope, saveConsent, type ConsentScope } from '../consent/consent';
import { ChildPanel } from './ChildPanel';
import { WeeklyInviteCard } from './WeeklyInviteCard';
import { childXp, deleteChild, exportChild, listChildren, type ChildRow, type ParentResult } from './api';
import { parentStrings as s } from './strings';

type Db = Pick<SupabaseClient, 'rpc'>;
type Xp = { kind: string; points: number; at: string }[];

/** Hands the zip to the browser as a file. Nothing is sent anywhere. */
export function saveZip(zip: Uint8Array): void {
  const url = URL.createObjectURL(new Blob([zip as BlobPart], { type: 'application/zip' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'my-child-data.zip';
  a.click();
  URL.revokeObjectURL(url);
}

const message = (r: ParentResult) => (r === 'ok' ? s.results.ok : s.results[r]);

export function ParentPage({ db, download = saveZip }: { db?: Db; download?: (zip: Uint8Array) => void }) {
  const client: Db = db ?? getSupabase();
  const [rows, setRows] = useState<ChildRow[] | null>(null);
  const [xp, setXp] = useState<Record<string, Xp>>({});
  const [failed, setFailed] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const [version, setVersion] = useState(0);
  const load = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let live = true;
    void (async () => {
      const { rows: list, result } = await listChildren(client);
      if (!live) return;
      if (result !== 'ok') {
        setFailed(true);
        return;
      }
      setFailed(false);
      setRows(list);
      const entries = await Promise.all(
        list.map(async (c) => [c.child_id, (await childXp(client, c.child_id)).rows] as const),
      );
      if (live) setXp(Object.fromEntries(entries));
    })();
    return () => {
      live = false;
    };
  }, [client, version]);

  const onToggle = async (childId: string, key: 'photo' | 'chat' | 'leaderboard', next: boolean) => {
    const child = rows?.find((r) => r.child_id === childId);
    if (!child) return;
    // Keep every other choice as it is; only the one switch changes.
    const scope = { ...defaultScope, ...(child.consent as Partial<ConsentScope>), [key]: next } as ConsentScope;
    const result = await saveConsent(client, childId, scope);
    setNote(result === 'ok' ? s.results.ok : s.results.error);
    if (result === 'ok') load();
  };

  const onGiveConsent = async (childId: string) => {
    const result = await saveConsent(client, childId, defaultScope);
    setNote(result === 'ok' ? s.results.ok : s.results.error);
    if (result === 'ok') load();
  };

  const onExport = async (childId: string) => {
    const { zip, result } = await exportChild(client, childId);
    if (zip) download(zip);
    setNote(message(result));
  };

  const onDelete = async (childId: string, word: string) => {
    const result = await deleteChild(client, childId, word);
    setNote(message(result));
    if (result === 'ok') load();
  };

  if (failed) return <ErrorState onRetry={load} />;
  if (rows === null) return <p role="status">Loading…</p>;
  return (
    <div className="mx-auto max-w-reading space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1>{s.title}</h1>
        <Link
          to="/parent/add-child"
          className={`inline-flex min-h-11 items-center rounded-full px-6 font-semibold ${
            rows.length === 0 ? 'bg-brand text-on-brand shadow-glow' : 'border border-border hover:bg-surface-raised'
          }`}
        >
          {s.addChild}
        </Link>
      </div>
      {note ? (
        <p role="status" className="rounded-input border border-border bg-surface-2 p-3">
          {note}
        </p>
      ) : null}
      {rows.length === 0 ? <EmptyState body={s.noChildren} /> : null}
      {rows.map((c) => (
        <div key={c.child_id} className="space-y-3">
          <ChildPanel
            child={c}
            onToggle={onToggle}
            onExport={onExport}
            onDelete={onDelete}
            onGiveConsent={onGiveConsent}
          />
          <Card>
            <h3>{s.xpTitle}</h3>
            <p className="text-sm text-muted">{s.xpNote}</p>
            <ul className="mt-2 space-y-1">
              {(xp[c.child_id] ?? []).map((e) => (
                <li key={`${e.kind}-${e.at}`} className="flex justify-between gap-3">
                  <span>{e.kind}</span>
                  <span className="tabular">
                    +{e.points} · {new Date(e.at).toLocaleDateString()}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      ))}
      <WeeklyInviteCard db={client} />
    </div>
  );
}
