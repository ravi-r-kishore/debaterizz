import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams, useSearchParams } from 'react-router-dom';
import { getSupabase } from '../../lib/supabase';
import { EmptyState, ErrorState } from '../shell/States';
import { DebateDetail, DebateList } from './DebateViews';
import { filterFromParams, loadDebate, loadDebates, loadMyRole, loadMySignup, loadRoster, pageFromParams } from './list';
import { listStrings as s } from './listStrings';
import { applyToDebate, rosterStrings, withdrawSignup, type ApplyKind, type Side } from './roster';

export function DebatesPage() {
  const [params, setParams] = useSearchParams();
  const filter = filterFromParams(params);
  const page = pageFromParams(params);
  const q = useQuery({ queryKey: ['debates', filter, page], queryFn: () => loadDebates(filter, page), retry: false });
  if (q.isError) return <ErrorState onRetry={() => void q.refetch()} />;
  return (
    <DebateList
      items={q.data ?? []}
      filter={filter}
      page={page}
      onFilter={(f) => setParams({ filter: f })}
      onPage={(p) => setParams({ filter, page: String(p) })}
    />
  );
}

export function DebateDetailPage() {
  const { id = '' } = useParams();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const debate = useQuery({ queryKey: ['debate', id], queryFn: () => loadDebate(id), retry: false });
  const roster = useQuery({ queryKey: ['roster', id], queryFn: () => loadRoster(id), retry: false });
  const mine = useQuery({ queryKey: ['my-signup', id], queryFn: () => loadMySignup(id), retry: false });
  const role = useQuery({ queryKey: ['my-role'], queryFn: loadMyRole, retry: false });

  if (debate.isError || roster.isError) return <ErrorState onRetry={() => void debate.refetch()} />;
  if (debate.isSuccess && !debate.data) return <EmptyState title={s.notFound} />;
  if (!debate.data) return null;

  const run = async (fn: () => Promise<keyof typeof rosterStrings.results>) => {
    setBusy(true);
    const r = await fn();
    setMessage(rosterStrings.results[r]);
    await Promise.all([qc.invalidateQueries({ queryKey: ['my-signup', id] }), qc.invalidateQueries({ queryKey: ['roster', id] })]);
    setBusy(false);
  };
  return (
    <DebateDetail
      debate={debate.data}
      roster={roster.data ?? []}
      mine={mine.data ?? null}
      viewerRole={role.data ?? null}
      busy={busy}
      message={message}
      onApply={(kind: ApplyKind, side: Side | null) => void run(() => applyToDebate(getSupabase(), id, kind, side))}
      onWithdraw={() => void run(() => withdrawSignup(getSupabase(), id))}
    />
  );
}
