// Pages: /operator, /operator/keys and /operator/access-log.
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ErrorState } from '../shell/States';
import { DeputyBannerLoader } from '../operator-seats/SeatsPage';
import { AccessLogView, KeysView, OperatorTodayView } from './OperatorViews';
import {
  loadAccessLog,
  loadKeys,
  loadOperatorToday,
  markKeyRotated,
  recordAccess,
  setOperatorAway,
  type AccessInput,
} from './today';

const todayText = () => new Date().toISOString().slice(0, 10);

// Each call is checked by the database (seat holder plus authenticator app). A refusal shows the plain error screen.
function useSave<A extends unknown[]>(action: (...a: A) => Promise<void>, refresh: string) {
  const client = useQueryClient();
  const [error, setError] = useState(false);
  const run = async (...a: A) => {
    try {
      await action(...a);
      setError(false);
    } catch {
      setError(true);
    }
    await client.invalidateQueries({ queryKey: [refresh] });
  };
  return { run, error };
}

export function OperatorTodayPage() {
  const q = useQuery({ queryKey: ['operator-today'], queryFn: loadOperatorToday, retry: false });
  const away = useSave(setOperatorAway, 'operator-today');
  if (q.isError) return <ErrorState onRetry={() => void q.refetch()} />;
  if (!q.data) return null;
  return (
    <>
      <DeputyBannerLoader />
      <OperatorTodayView data={q.data} now={new Date()} onAway={away.run} error={away.error} />
    </>
  );
}

export function OperatorKeysPage() {
  const q = useQuery({ queryKey: ['operator-keys'], queryFn: loadKeys, retry: false });
  const mark = useSave(markKeyRotated, 'operator-keys');
  if (q.isError) return <ErrorState onRetry={() => void q.refetch()} />;
  if (!q.data) return null;
  return <KeysView keys={q.data} onMark={mark.run} today={todayText()} error={mark.error} />;
}

export function OperatorAccessLogPage() {
  const q = useQuery({ queryKey: ['operator-access'], queryFn: loadAccessLog, retry: false });
  const save = useSave((i: AccessInput) => recordAccess(i), 'operator-access');
  if (q.isError) return <ErrorState onRetry={() => void q.refetch()} />;
  if (!q.data) return null;
  return <AccessLogView entries={q.data} onSave={save.run} error={save.error} today={todayText()} />;
}
