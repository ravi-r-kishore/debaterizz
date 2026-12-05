// The keyboard help dialog in the debate room.
import { useEffect, useRef } from 'react';
import { roomStrings as s } from './strings';

/** Keyboard help. Escape closes it, focus moves in and returns to where it was, and Tab stays inside. */
export function HelpDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const before = document.activeElement as HTMLElement | null;
    closeBtn.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      } else if (e.key === 'Tab') {
        e.preventDefault(); // the only control is Close, so focus stays on it
        closeBtn.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      before?.focus();
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-bg/80 p-4">
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-labelledby="help-h"
        className="w-full max-w-md space-y-3 rounded-panel border border-border bg-surface p-5 shadow-modal"
      >
        <h2 id="help-h">{s.helpTitle}</h2>
        <p>{s.helpIntro}</p>
        <dl className="space-y-2">
          {s.keys.map(([k, what]) => (
            <div key={k} className="flex gap-3">
              <dt className="min-w-24 font-semibold"><kbd>{k}</kbd></dt>
              <dd>{what}</dd>
            </div>
          ))}
        </dl>
        <button ref={closeBtn} type="button" onClick={onClose} className="min-h-11 rounded-full bg-brand px-6 font-semibold text-on-brand">
          {s.helpClose}
        </button>
      </div>
    </div>
  );
}
