import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { Spinner } from './Spinner';
import { uiStrings as s } from './strings';

type Variant = 'primary' | 'secondary' | 'white' | 'ghost' | 'danger';
const look: Record<Variant, string> = {
  // py-3 plus a 24 px line makes the primary button 48 px high (design README section 1).
  primary: 'bg-brand text-on-brand border-transparent py-3 shadow-glow',
  secondary: 'bg-transparent text-text border-border hover:bg-surface-raised',
  white: 'bg-ink text-bg border-transparent',
  ghost: 'bg-transparent text-text border-transparent hover:bg-surface-raised',
  // Outline, so a destructive action never looks like the filled primary (UX review).
  danger: 'bg-transparent text-brand-text border-danger hover:bg-surface-raised',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  loading?: boolean;
}

/** One primary button per screen. Pill shape, 44 px target, spinner while loading. */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'primary',
    loading = false,
    className = '',
    children,
    disabled,
    type = 'button',
    ...rest
  },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      {...rest}
      disabled={disabled || loading}
      aria-busy={loading ? 'true' : undefined}
      className={`inline-flex min-h-11 min-w-11 items-center whitespace-nowrap justify-center gap-2 rounded-full border px-6 font-semibold transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-40 ${look[variant]} ${className}`}
    >
      {loading ? <Spinner label={s.saving} compact /> : null}
      {children}
    </button>
  );
});
