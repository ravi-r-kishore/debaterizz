import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { authStrings as s } from './strings';

interface FieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  hint?: string;
  type?: 'text' | 'email' | 'password';
  autoComplete?: string;
}

/** Label above the input, hint and error below it, with the error tied to the input. 44 px targets. */
export function Field({
  id,
  label,
  value,
  onChange,
  error,
  hint,
  type = 'text',
  autoComplete,
}: FieldProps) {
  const [shown, setShown] = useState(false);
  const isPassword = type === 'password';
  const describedBy =
    [hint ? `${id}-hint` : '', error ? `${id}-error` : ''].filter(Boolean).join(' ') || undefined;
  const Icon = shown ? EyeOff : Eye;
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block font-medium">
        {label}
      </label>
      <div className="flex gap-2">
        <input
          id={id}
          type={isPassword && shown ? 'text' : type}
          value={value}
          autoComplete={autoComplete}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          onChange={(e) => onChange(e.target.value)}
          className={`min-h-11 w-full rounded-input border bg-surface px-3 text-text ${error ? 'border-danger' : 'border-border'}`}
        />
        {isPassword ? (
          <button
            type="button"
            aria-pressed={shown}
            onClick={() => setShown(!shown)}
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-input border border-border bg-surface px-3 text-text"
          >
            <Icon size={20} aria-hidden="true" />
            <span>{shown ? s.hide : s.show}</span>
          </button>
        ) : null}
      </div>
      {hint ? (
        <p id={`${id}-hint`} className="text-sm text-muted">
          {hint}
        </p>
      ) : null}
      {/* The error line keeps its height when empty, so fields below never jump (UX review 2026-12-05). */}
      <p id={`${id}-error`} role={error ? 'alert' : undefined} className="min-h-5 text-sm text-danger">
        {error ?? ''}
      </p>
    </div>
  );
}
