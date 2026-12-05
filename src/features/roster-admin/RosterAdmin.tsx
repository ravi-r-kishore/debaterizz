// The council's roster block on the debate page: loads applicants and hands them to RosterManager.
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getSupabase } from '../../lib/supabase';
import { assignRole, rosterStrings, unassignRole, type RosterResult } from '../debates/roster';
import type { RosterEntry } from '../debates/list';
import { RosterManager, type Applicant } from './RosterManager';

async function loadApplicants(debateId: string): Promise<Applicant[]> {
  const { data, error } = await getSupabase()
    .from('signups')
    .select('user_id, kind, preferred_side, status, profiles(display_name)')
    .eq('debate_id', debateId)
    .order('created_at', { ascending: true })
    .limit(200);
  if (error) throw error;
  return ((data ?? []) as unknown as Array<Omit<Applicant, 'display_name'> & { profiles: { display_name: string } | null }>).map(
    ({ profiles, ...rest }) => ({ ...rest, display_name: profiles?.display_name ?? '' }),
  );
}

/** Council-only block on the debate page. The server decides who may assign; the buttons hide for others. */
export function RosterAdmin({ debateId, roster, canAct }: { debateId: string; roster: RosterEntry[]; canAct: boolean }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const q = useQuery({ queryKey: ['applicants', debateId], queryFn: () => loadApplicants(debateId), retry: false });
  const run = async (fn: () => Promise<RosterResult>) => {
    setBusy(true);
    setMessage(rosterStrings.results[await fn()]);
    await Promise.all([qc.invalidateQueries({ queryKey: ['roster', debateId] }), qc.invalidateQueries({ queryKey: ['applicants', debateId] })]);
    setBusy(false);
  };
  return (
    <RosterManager
      applicants={q.data ?? []}
      roster={roster}
      canAct={canAct}
      busy={busy}
      message={message}
      onAssign={(u, role, seat) => void run(() => assignRole(getSupabase(), debateId, u, role, seat))}
      onUnassign={(u) => void run(() => unassignRole(getSupabase(), debateId, u))}
    />
  );
}
