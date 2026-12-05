// Design kit: the small uppercase label above a headline.
import type { ReactNode } from 'react';

/** Small uppercase label above a headline, with the red square (one of the allowed glows). */
export function Eyebrow({ children }: { children: ReactNode }) {
  return (
    <p className="inline-flex items-center gap-2 text-xs font-medium uppercase tracking-[1px] text-ink-muted">
      <span aria-hidden="true" className="h-2 w-2 bg-brand" style={{ boxShadow: 'var(--glow-dot)' }} />
      {children}
    </p>
  );
}
