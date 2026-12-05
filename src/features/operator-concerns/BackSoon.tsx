// The "back soon" page everyone else sees while maintenance mode is on.
import { concernStrings as s } from './strings';

/** Shown to everyone but the two adults while the maintenance switch is on. No technical text. */
export function BackSoon() {
  return (
    <main className="mx-auto max-w-xl space-y-3 p-6 text-center">
      <h1>{s.backSoonTitle}</h1>
      <p>{s.backSoonBody}</p>
    </main>
  );
}
