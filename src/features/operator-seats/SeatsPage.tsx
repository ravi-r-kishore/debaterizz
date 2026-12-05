// Page: /operator/seats, and the loader for the "no Deputy yet" banner.
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getSupabase } from '../../lib/supabase';
import { addSeat, listSeats, needsDeputy, removeSeat } from './api';
import { DeputyBanner, Seats } from './Seats';

export function SeatsPage() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['op-seats'], queryFn: () => listSeats(getSupabase()) });
  const then = async (p: Promise<boolean>) => {
    const ok = await p;
    await qc.invalidateQueries({ queryKey: ['op-seats'] });
    await qc.invalidateQueries({ queryKey: ['op-needs-deputy'] });
    return ok;
  };
  if (!q.data) return null;
  return (
    <Seats
      seats={q.data}
      onAdd={(p, seat) => then(addSeat(getSupabase(), p, seat))}
      onRemove={(p) => then(removeSeat(getSupabase(), p))}
    />
  );
}

/** Shown at the top of every operator page until a Deputy holds a seat (O-03). */
export function DeputyBannerLoader() {
  const q = useQuery({ queryKey: ['op-needs-deputy'], queryFn: () => needsDeputy(getSupabase()), retry: false });
  return <DeputyBanner needed={q.data === true} />;
}
