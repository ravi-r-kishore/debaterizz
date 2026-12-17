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
  // Big and centred, right under the hero (Kashvi, 2026-12-17). Numbers in gold.
  return (
    <section aria-label={s.home.totalsLabel} className="rounded-panel border border-line bg-surface px-6 py-8">
      <p className="mb-4 text-center text-xs font-medium uppercase tracking-[1px] text-ink-muted">
        {s.home.totalsLabel}
      </p>
      <dl className="flex justify-center gap-x-10 text-center sm:gap-x-16">
        <div className="flex flex-col-reverse">
          <dt className="text-lg text-muted">{s.home.debatesHeld}</dt>
          <dd className="text-5xl font-bold text-accent-gold sm:text-6xl">{q.data.debates_held}</dd>
        </div>
        <div className="flex flex-col-reverse">
          <dt className="text-lg text-muted">{s.home.dossiersPublished}</dt>
          <dd className="text-5xl font-bold text-accent-gold sm:text-6xl">{q.data.dossiers_published}</dd>
        </div>
      </dl>
    </section>
  );
}
