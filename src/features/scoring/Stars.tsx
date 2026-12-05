// A 1 to 5 rating input made of radio buttons.
import { useId } from 'react';

/** A 1 to 5 choice made of radio buttons, so it works by keyboard and screen reader. */
export function Rating({ label, value, onChange, disabled }: { label: string; value: number; onChange: (n: number) => void; disabled?: boolean }) {
  const name = useId();
  return (
    <fieldset className="flex flex-wrap items-center gap-2" disabled={disabled}>
      <legend className="sr-only">{label}</legend>
      <span aria-hidden="true" className="w-32 text-sm">{label}</span>
      {[1, 2, 3, 4, 5].map((n) => (
        <label key={n} className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-md border border-border px-2 has-[:checked]:bg-brand has-[:checked]:text-white">
          <input type="radio" name={name} className="sr-only" checked={value === n} onChange={() => onChange(n)} aria-label={`${label} ${n}`} />
          <span aria-hidden="true">{n}</span>
        </label>
      ))}
    </fieldset>
  );
}
