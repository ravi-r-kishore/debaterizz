import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { getSupabase } from '../../lib/supabase';
import { publicStrings as s } from './strings';

function Totals() {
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
      <dl className="flex gap-8">
        <div>
          <dd className="text-2xl font-bold">{q.data.debates_held}</dd>
          <dt className="text-muted">{s.home.debatesHeld}</dt>
        </div>
        <div>
          <dd className="text-2xl font-bold">{q.data.dossiers_published}</dd>
          <dt className="text-muted">{s.home.dossiersPublished}</dt>
        </div>
      </dl>
    </section>
  );
}

/** The home page stays in the first load; the other public pages load on demand (see App.tsx). */
export function PublicHomePage() {
  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <h1>{s.home.heading}</h1>
        <p className="text-muted">{s.home.sub}</p>
        <p>
          {s.home.rotatingLead} <strong>{s.home.rotating[0]}</strong>
        </p>
      </header>
      <nav aria-label={s.home.doorsLabel} className="flex flex-wrap gap-3">
        <Link to="/signup?as=parent" className="btn">
          {s.home.doorParent}
        </Link>
        <Link to="/signup?as=invite" className="btn">
          {s.home.doorInvite}
        </Link>
        <Link to="/login" className="btn">
          {s.home.doorLogin}
        </Link>
      </nav>
      <section>
        <h2>{s.home.howTitle}</h2>
        <ol className="list-decimal space-y-1 pl-6">
          {s.home.how.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ol>
      </section>
      <section>
        <h2>{s.home.upcomingTitle}</h2>
        <p className="text-muted">{s.home.upcomingEmpty}</p>
      </section>
      <Totals />
    </div>
  );
}
