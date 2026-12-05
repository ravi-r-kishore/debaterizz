// Page: /operator/mentors.
import { useQuery } from '@tanstack/react-query';
import { getSupabase } from '../../lib/supabase';
import { decideMentor, listPending, recommendMentor } from './api';
import { MentorQueue } from './MentorQueue';

export function MentorQueuePage() {
  const q = useQuery({ queryKey: ['pending-mentors'], queryFn: () => listPending(getSupabase()) });
  return (
    <MentorQueue
      rows={q.data ?? []}
      onRecommend={(id, n) => recommendMentor(getSupabase(), id, n)}
      onDecide={(id, d, n) => decideMentor(getSupabase(), id, d, n)}
    />
  );
}
