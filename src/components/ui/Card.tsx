import type { HTMLAttributes } from 'react';

/** Solid card: border and a very light shadow. No blur, no glow. */
export function Card({ className = '', ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      {...rest}
      className={`rounded-card border border-border bg-surface p-4 text-text shadow-card ${className}`}
    />
  );
}
