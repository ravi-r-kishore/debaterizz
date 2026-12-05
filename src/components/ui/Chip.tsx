// Design kit: filter chip (a toggle button with aria-pressed).
import { Check } from 'lucide-react';
import type { ReactNode } from 'react';

/** Filter chip: a toggle button. The pressed state shows a tick as well as a colour. */
export function Chip({
  pressed,
  onToggle,
  children,
}: {
  pressed: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onToggle}
      className={`inline-flex min-h-11 items-center gap-1 rounded-full border px-4 text-sm font-medium transition-colors duration-150 ${
        pressed ? 'border-brand bg-surface-raised text-brand-text'
          : 'border-border bg-surface text-text hover:bg-surface-raised'
      }`}
    >
      {pressed ? <Check aria-hidden="true" size={16} /> : null}
      {children}
    </button>
  );
}
