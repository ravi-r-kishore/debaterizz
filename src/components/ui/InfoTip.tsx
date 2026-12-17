// Design kit: an (i) button that explains something. Opens on hover, on keyboard focus and on tap.
import { useEffect, useId, useState, type ReactNode } from 'react';
import { Info } from 'lucide-react';

export function InfoTip({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);
  return (
    <span className="relative inline-flex" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-describedby={open ? id : undefined}
        onClick={() => setOpen((o) => !o)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-muted hover:text-text"
      >
        <Info aria-hidden="true" size={18} />
      </button>
      {open ? (
        <span
          id={id}
          role="tooltip"
          className="absolute left-1/2 top-full z-30 w-64 -translate-x-1/2 rounded-card border border-border bg-surface-raised p-3 text-sm font-normal text-text shadow-modal"
        >
          {children}
        </span>
      ) : null}
    </span>
  );
}
