import { Circle, Square } from 'lucide-react';
import { uiStrings as s } from './strings';

/** Proposition is a blue square, Opposition an orange circle, each with its word. */
export function SideBadge({ side }: { side: 'prop' | 'opp' }) {
  const prop = side === 'prop';
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border bg-surface px-3 py-1 text-sm font-semibold ${
        prop ? 'border-prop text-prop' : 'border-opp text-opp'
      }`}
    >
      {prop ? (
        <Square aria-hidden="true" size={14} fill="currentColor" />
      ) : (
        <Circle aria-hidden="true" size={14} fill="currentColor" />
      )}
      {prop ? s.proposition : s.opposition}
    </span>
  );
}
