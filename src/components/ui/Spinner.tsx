// Design kit: loading indicator with a visible word.
import { Loader2 } from 'lucide-react';
import { uiStrings as s } from './strings';

/** A turning icon plus a word, so it never relies on motion alone. */
export function Spinner({
  label = s.loading,
  compact = false,
}: {
  label?: string;
  compact?: boolean;
}) {
  return (
    <span role="status" className="inline-flex items-center gap-2">
      <Loader2 aria-hidden="true" size={20} className="motion-safe:animate-spin" />
      <span className={compact ? 'sr-only' : ''}>{label}</span>
    </span>
  );
}
