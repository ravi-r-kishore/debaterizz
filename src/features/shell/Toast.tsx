// Short pop-up messages ("Saved"). Use useToast() inside ToastProvider.
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { shellStrings as s } from './strings';

interface ToastItem {
  id: number;
  message: string;
  leaving?: boolean;
}
const TOAST_STAY_MS = 4000;
const TOAST_OUT_MS = 200;
interface ToastApi {
  show: (message: string) => void;
}

const ToastContext = createContext<ToastApi | null>(null);
let nextId = 1;

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const dismiss = useCallback((id: number) => setItems((l) => l.filter((t) => t.id !== id)), []);
  const show = useCallback(
    (message: string) => {
      const id = nextId++;
      setItems((l) => [...l, { id, message }]);
      // Stay 4 s, slide out for 200 ms, then go.
      window.setTimeout(() => setItems((l) => l.map((t) => (t.id === id ? { ...t, leaving: true } : t))), TOAST_STAY_MS);
      window.setTimeout(() => dismiss(id), TOAST_STAY_MS + TOAST_OUT_MS);
    },
    [dismiss],
  );
  const api = useMemo(() => ({ show }), [show]);
  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        role="status"
        aria-live="polite"
        aria-label={s.toastRegion}
        className="fixed bottom-20 left-1/2 z-50 flex w-[min(24rem,92vw)] -translate-x-1/2 flex-col gap-2 lg:bottom-6"
      >
        {items.map((t) => (
          <div
            key={t.id}
            className={`${t.leaving ? 'toast-out' : 'toast-in'} flex items-center justify-between gap-3 rounded-card border border-border bg-surface p-3 text-text shadow-modal`}
          >
            <span>{t.message}</span>
            <button
              type="button"
              onClick={() => dismiss(t.id)}
              className="min-h-11 min-w-11 rounded-input px-2 text-muted"
            >
              {s.dismiss}
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
