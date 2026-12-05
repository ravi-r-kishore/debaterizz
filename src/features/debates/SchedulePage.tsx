// Page: /council/schedule. Loads approved motions and sends the form to schedule_debate.
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { getSupabase } from '../../lib/supabase';
import { CouncilGate } from '../council/pages';
import { ErrorState } from '../shell/States';
import { ScheduleForm, type MotionOption } from './ScheduleForm';
import { scheduleDebate, type DebateForm } from './schedule';
import { strings as s } from './strings';

async function loadApprovedMotions(): Promise<MotionOption[]> {
  const { data, error } = await getSupabase()
    .from('motions')
    .select('id, text')
    .eq('status', 'approved')
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw error;
  return (data ?? []) as MotionOption[];
}

export function SchedulePage() {
  const q = useQuery({ queryKey: ['approved-motions'], queryFn: loadApprovedMotions, retry: false });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [madeId, setMadeId] = useState<string | null>(null);
  const submit = async (f: DebateForm) => {
    setBusy(true);
    const r = await scheduleDebate(getSupabase(), f);
    setMessage(s.results[r.result === 'ok' ? 'ok' : r.result]);
    setMadeId(r.result === 'ok' ? (r.id ?? null) : null);
    setBusy(false);
  };
  return (
    <CouncilGate>
      {(canAct) =>
        q.isError ? (
          <ErrorState onRetry={() => void q.refetch()} />
        ) : (
          <div className="space-y-5">
            <h1>{s.scheduleTitle}</h1>
            {canAct ? (
              <ScheduleForm motions={q.data ?? []} message={message} busy={busy} onSubmit={(f) => void submit(f)} />
            ) : (
              <p>{s.results.not_allowed}</p>
            )}
            {madeId ? (
              <Link to={`/debates/${madeId}`} className="inline-flex min-h-11 items-center underline">
                {s.viewIt}
              </Link>
            ) : null}
          </div>
        )
      }
    </CouncilGate>
  );
}
