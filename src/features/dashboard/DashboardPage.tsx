// Page: /me. Loads what the signed-in person needs and shows the student dashboard or the mentor home.
import { useQuery } from '@tanstack/react-query';
import { getSupabase } from '../../lib/supabase';
import { freezeThisWeek, loadBadges, loadMyProgress } from '../engagement/api';
import { loadViewer } from '../session/viewer';
import { listChildren } from '../parent-dashboard/api';
import { loadDebates, loadMyId } from '../debates/list';
import { listMyDossiers, trackerKind } from '../dossier/submit';
import { submitStrings } from '../dossier/submitStrings';
import { Dashboard, type NextDebate } from './Dashboard';
import { MentorHome } from './MentorHome';

async function loadMentorHome() {
  const [rows, me] = await Promise.all([loadDebates('upcoming', 1), loadMyId()]);
  const mine = me ? await listMyDossiers(me) : [];
  return {
    debates: rows.map((r) => ({ id: r.id, startsAt: r.starts_at, motion: r.motion_text })),
    dossiers: mine.map((d) => ({
      id: d.id,
      motion: d.motion || '(untitled)',
      statusWord: submitStrings.status[trackerKind(d.status, d.latest)],
    })),
  };
}

async function loadNextDebate(): Promise<NextDebate | null> {
  const { data, error } = await getSupabase()
    .from('debates')
    .select('id, starts_at, motions(text)')
    .in('status', ['scheduled', 'open', 'live'])
    .gte('starts_at', new Date(Date.now() - 3 * 3600 * 1000).toISOString())
    .order('starts_at')
    .limit(1)
    .maybeSingle();
  if (error || !data) return null;
  const motion = (data as unknown as { motions: { text: string } | null }).motions;
  return {
    id: data.id as string,
    startsAt: data.starts_at as string,
    motion: motion?.text ?? null,
  };
}

export function DashboardPage() {
  const q = useQuery({ queryKey: ['next-debate'], queryFn: loadNextDebate, retry: false });
  const viewer = useQuery({ queryKey: ['viewer-role'], queryFn: () => loadViewer(getSupabase()), retry: false });
  const role = viewer.data?.role;
  const mentor = useQuery({ queryKey: ['mentor-home'], queryFn: loadMentorHome, retry: false, enabled: role === 'mentor' });
  const progress = useQuery({
    queryKey: ['my-progress'],
    queryFn: () => loadMyProgress(getSupabase()),
    retry: false,
    enabled: role === 'student',
  });
  const badges = useQuery({
    queryKey: ['badges'],
    queryFn: () => loadBadges(getSupabase()),
    retry: false,
    enabled: role === 'student',
  });
  const children = useQuery({
    queryKey: ['parent-children'],
    queryFn: () => listChildren(getSupabase()),
    retry: false,
    enabled: role === 'parent',
  });
  const waiting = (children.data?.rows ?? []).filter((c) => c.status === 'pending').map((c) => c.display_name);
  if (role === 'mentor') return <MentorHome debates={mentor.data?.debates ?? []} dossiers={mentor.data?.dossiers ?? []} />;
  return (
    <Dashboard
      nextDebate={q.data ?? null}
      xp={progress.data?.xp ?? 0}
      streakWeeks={progress.data?.streakWeeks ?? 0}
      badges={badges.data ?? []}
      isParent={role === 'parent'}
      waitingForConsent={waiting}
      onFreeze={role === 'student' ? () => freezeThisWeek(getSupabase()) : undefined}
    />
  );
}
