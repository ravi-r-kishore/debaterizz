import { useId } from 'react';

export interface ConsentSwitchProps {
  label: string;
  help: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}

/** One consent row: a named switch with a one-line explanation. State is shown in words too, not colour alone. */
export function ConsentSwitch({ label, help, checked, disabled = false, onChange }: ConsentSwitchProps) {
  const helpId = useId();
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <div className="min-w-0">
        <p className="font-semibold">{label}</p>
        <p id={helpId} className="text-sm text-muted">
          {help}
        </p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        aria-describedby={helpId}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full px-1 font-semibold disabled:cursor-not-allowed disabled:opacity-40"
      >
        {/* A real switch shape: a track that turns red with the knob on the right when on (UX review). */}
        <span
          data-switch-track
          aria-hidden="true"
          className={`relative inline-block h-7 w-12 rounded-full border transition-colors duration-150 ${
            checked ? 'border-transparent bg-brand' : 'border-border bg-surface-2'
          }`}
        >
          <span
            className={`absolute top-1/2 h-5 w-5 -translate-y-1/2 rounded-full transition-all duration-150 ${
              checked ? 'left-6 bg-on-brand' : 'left-1 bg-muted'
            }`}
          />
        </span>
        <span className="w-8 text-left">{checked ? 'On' : 'Off'}</span>
      </button>
    </div>
  );
}
