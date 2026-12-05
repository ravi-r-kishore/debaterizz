// Pages: /me/badges and /leaderboard.
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getSupabase } from '../../lib/supabase';
import { loadBadges, loadLeaderboard, type Scope } from './api';
import { BadgeGallery } from './BadgeGallery';
import { Leaderboard } from './Leaderboard';
import { engagementStrings as s } from './strings';

export function BadgesPage() {
  const q = useQuery({ queryKey: ['badges'], queryFn: () => loadBadges(getSupabase()), retry: false });
  if (q.isError) return <p role="alert">{s.loadError}</p>;
  return <BadgeGallery badges={q.data ?? []} />;
}

export function LeaderboardPage() {
  const [scope, setScope] = useState<Scope>('global');
  const q = useQuery({
    queryKey: ['leaderboard', scope],
    queryFn: () => loadLeaderboard(getSupabase(), scope),
    retry: false,
  });
  if (q.isError) return <p role="alert">{s.loadError}</p>;
  return <Leaderboard scope={scope} onScope={setScope} rows={q.data ?? []} />;
}
