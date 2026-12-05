// Loads a debate's published result for the debate page.
import { useQuery } from '@tanstack/react-query';
import { getSupabase } from '../../lib/supabase';
import { ResultsView, type PublishedResult } from './ResultsView';

async function loadResult(debate: string): Promise<PublishedResult | null> {
  // Row security returns the row only after it is published (or to the council).
  const { data, error } = await getSupabase()
    .from('results')
    .select('winner_side, recap_md, published_at')
    .eq('debate_id', debate)
    .maybeSingle();
  if (error) throw error;
  if (!data || !data.published_at || new Date(data.published_at) > new Date()) return null;
  return { winner_side: data.winner_side, recap_md: data.recap_md };
}

export function ResultsPanel({ debateId }: { debateId: string }) {
  const q = useQuery({ queryKey: ['result', debateId], queryFn: () => loadResult(debateId), retry: false });
  return <ResultsView result={q.data ?? null} />;
}
