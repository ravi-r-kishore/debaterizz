// The totals strip on the home page, from public_totals (counts only, no names).
import { useQuery } from '@tanstack/react-query';
import { getSupabase } from '../../lib/supabase';
import { publicStrings as s } from './strings';

/** Aggregate counts from our own database only (PRD 13.1). Plain numbers, no animation. */
export default function Totals() {
  const q = useQuery({
    queryKey: ['public-totals'],
    queryFn: async () => {
      const { data, error } = await getSupabase().rpc('public_totals');
      if (error) throw error;
      const row = Array.isArray(data) ? data[0] : data;
      return row as { debates_held: number; dossiers_published: number };
    },
    retry: false,
  });
  if (!q.data) return null;
  return (
    <section aria-label={s.home.totalsLabel}>
      <dl className="flex gap-10">
        <div>
          <dd className="text-3xl font-bold">{q.data.debates_held}</dd>
          <dt className="text-muted">{s.home.debatesHeld}</dt>
        </div>
        <div>
          <dd className="text-3xl font-bold">{q.data.dossiers_published}</dd>
          <dt className="text-muted">{s.home.dossiersPublished}</dt>
        </div>
      </dl>
    </section>
  );
}
