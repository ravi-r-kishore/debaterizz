// Page: /operator/hidden. Items the council hid, pending takedowns, and reports older than 48 hours.
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getSupabase } from '../../lib/supabase';
import { cancelTakedown, confirmTakedown, hiddenReview, listHidden, listOver48, listTakedowns } from './api';
import { Hidden } from './Hidden';

export function HiddenPage() {
  const qc = useQueryClient();
  const c = () => getSupabase();
  const hidden = useQuery({ queryKey: ['op-hidden'], queryFn: () => listHidden(c()) });
  const takedowns = useQuery({ queryKey: ['op-takedowns'], queryFn: () => listTakedowns(c()) });
  const over48 = useQuery({ queryKey: ['op-over48'], queryFn: () => listOver48(c()) });
  const then = async (p: Promise<boolean>) => {
    const ok = await p;
    await qc.invalidateQueries({ queryKey: ['op-hidden'] });
    await qc.invalidateQueries({ queryKey: ['op-takedowns'] });
    return ok;
  };
  return (
    <Hidden
      hidden={hidden.data ?? []}
      takedowns={takedowns.data ?? []}
      over48={over48.data ?? []}
      onReview={(id, d) => then(hiddenReview(c(), id, d))}
      onConfirmTakedown={(id) => then(confirmTakedown(c(), id))}
      onCancelTakedown={(id) => then(cancelTakedown(c(), id))}
    />
  );
}
