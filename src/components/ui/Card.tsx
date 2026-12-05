// Design kit: the basic panel used across the app. Import kit parts from src/components/ui.
import type { HTMLAttributes } from 'react';

/** Solid card: border and a very light shadow. No blur. Glow only through the one shadow-glow recipe. */
export function Card({ className = '', ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      {...rest}
      className={`rounded-panel border border-border bg-surface p-4 text-text shadow-card ${className}`}
    />
  );
}
