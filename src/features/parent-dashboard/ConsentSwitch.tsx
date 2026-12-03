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
        className={`inline-flex min-h-11 min-w-20 items-center justify-center rounded-full border px-4 font-semibold disabled:opacity-60 ${
          checked ? 'border-transparent bg-brand text-on-brand' : 'border-border bg-surface text-text'
        }`}
      >
        {checked ? 'On' : 'Off'}
      </button>
    </div>
  );
}
