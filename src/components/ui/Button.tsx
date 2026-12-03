import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { Spinner } from './Spinner';
import { uiStrings as s } from './strings';

type Variant = 'primary' | 'secondary' | 'danger';
const look: Record<Variant, string> = {
  primary: 'bg-brand text-on-brand border-transparent',
  secondary: 'bg-surface text-text border-border hover:bg-surface-2',
  danger: 'bg-danger text-on-solid border-transparent',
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
      className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full border px-6 font-semibold transition-colors duration-150 disabled:opacity-60 ${look[variant]} ${className}`}
    >
      {loading ? <Spinner label={s.saving} compact /> : null}
      {children}
    </button>
  );
});
