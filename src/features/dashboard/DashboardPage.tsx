import { useQuery } from '@tanstack/react-query';
import { getSupabase } from '../../lib/supabase';
import { freezeThisWeek, loadMyProgress } from '../engagement/api';
import { loadViewer } from '../session/viewer';
import { Dashboard, type NextDebate } from './Dashboard';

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
  const progress = useQuery({
    queryKey: ['my-progress'],
    queryFn: () => loadMyProgress(getSupabase()),
    retry: false,
    enabled: role === 'student',
  });
  return (
    <Dashboard
      nextDebate={q.data ?? null}
      xp={progress.data?.xp ?? 0}
      streakWeeks={progress.data?.streakWeeks ?? 0}
      isParent={role === 'parent'}
      onFreeze={role === 'student' ? () => freezeThisWeek(getSupabase()) : undefined}
    />
  );
}
