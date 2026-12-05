// Pages: /debates and /debates/:id. The debate page also hosts the live room, scoring and results.
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams, useSearchParams } from 'react-router-dom';
import { getSupabase } from '../../lib/supabase';
import { EmptyState, ErrorState } from '../shell/States';
import { DebateDetail, DebateList } from './DebateViews';
import { ResultsPanel } from '../results/ResultsPanel';
import { ScoringPanel } from '../scoring/ScoringPanel';
import { LiveRoom } from '../debate-room/LiveRoom';
import { RosterAdmin } from '../roster-admin/RosterAdmin';
import { MeetOpenButton, MeetPanel } from './MeetPanel';
import { getMeetLink, meetStrings, saveMeetLink } from './meet';
import { filterFromParams, loadDebate, loadDebates, loadMyId, loadMyRole, loadMySignup, loadRoster, pageFromParams } from './list';
import { listStrings as s } from './listStrings';
import { applyToDebate, rosterStrings, withdrawSignup, type ApplyKind, type Side } from './roster';

export function DebatesPage() {
  const [params, setParams] = useSearchParams();
  const filter = filterFromParams(params);
  const page = pageFromParams(params);
  const q = useQuery({ queryKey: ['debates', filter, page], queryFn: () => loadDebates(filter, page), retry: false });
  const role = useQuery({ queryKey: ['my-role'], queryFn: loadMyRole, retry: false });
  if (q.isError) return <ErrorState onRetry={() => void q.refetch()} />;
  return (
    <DebateList
      isMentor={role.data === 'mentor'}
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
  const [meetMessage, setMeetMessage] = useState<string | null>(null);
  const debate = useQuery({ queryKey: ['debate', id], queryFn: () => loadDebate(id), retry: false });
  const roster = useQuery({ queryKey: ['roster', id], queryFn: () => loadRoster(id), retry: false });
  const mine = useQuery({ queryKey: ['my-signup', id], queryFn: () => loadMySignup(id), retry: false });
  const role = useQuery({ queryKey: ['my-role'], queryFn: loadMyRole, retry: false });

  const link = useQuery({ queryKey: ['meet-link', id], queryFn: () => getMeetLink(id), retry: false });
  const meId = useQuery({ queryKey: ['my-id'], queryFn: loadMyId, retry: false });
  const canEdit = role.data === 'council' || (roster.data ?? []).some((e) => e.role === 'moderator' && e.user_id === meId.data);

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
  const live = debate.data.status !== 'finished' && debate.data.status !== 'cancelled';
  const saveLink = async (link: string | null) => {
    const r = await saveMeetLink(id, link);
    setMeetMessage(r === 'ok' ? (link ? meetStrings.saved : meetStrings.cleared) : meetStrings[r]);
    await qc.invalidateQueries({ queryKey: ['meet-link', id] });
  };
  const meetPanel = link.data || canEdit ? <MeetPanel link={link.data ?? null} canEdit={canEdit && live} message={meetMessage} onSave={(l) => void saveLink(l)} /> : null;
  // The live room is for signed-in people only; the server's rules still decide what each may do.
  if (debate.data.status === 'live' && role.data) {
    return (
      <div className="space-y-6">
        <LiveRoom
          debateId={id}
          motion={debate.data.motion_text}
          status={debate.data.status}
          roster={roster.data ?? []}
          myId={meId.data ?? null}
          isModerator={canEdit}
          meet={link.data ? <MeetOpenButton link={link.data} /> : null}
        />
        {canEdit ? meetPanel : null}
      </div>
    );
  }
  return (
    <div className="space-y-6">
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
      {/* The server returns the link only to rostered users and council; everyone else gets null and no panel. */}
      {meetPanel}
      {role.data === 'council' && (debate.data.status === 'scheduled' || debate.data.status === 'open') ? (
        <RosterAdmin debateId={id} roster={roster.data ?? []} canAct />
      ) : null}
      {debate.data.status === 'finished' ? <ResultsPanel debateId={id} /> : null}
      {debate.data.status === 'finished' && role.data ? <ScoringPanel debateId={id} roster={roster.data ?? []} myId={meId.data ?? null} /> : null}
    </div>
  );
}
