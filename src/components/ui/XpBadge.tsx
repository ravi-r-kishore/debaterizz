// Design kit: the gold XP pill.
import { Zap } from 'lucide-react';
import { uiStrings as s } from './strings';

/** Gold XP pill. The number and the word XP are always shown. */
export function XpBadge({ amount }: { amount: number }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-xp px-3 py-1 text-sm font-semibold text-on-xp">
      <Zap aria-hidden="true" size={14} fill="currentColor" />
      {amount} {s.xp}
    </span>
  );
}
