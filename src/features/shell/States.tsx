// Shared empty, error and "go home" states. Use these instead of a blank screen.
import { Link } from 'react-router-dom';
import { Art } from '../../components/art/Art';
import { shellStrings as s } from './strings';

/** Friendly, never-shaming empty state. Uses h2 so the page keeps its single h1. */
export function EmptyState({ title = s.emptyTitle, body }: { title?: string; body?: string }) {
  return (
    <section className="rounded-panel border border-border bg-surface p-6 text-center">
      {/* The mic mascot peeking out of a folder (2026-12-17 art). */}
      <Art name="empty-folder" className="mx-auto mb-2 h-28 w-28 rounded-card" />
      <h2>{title}</h2>
      {body ? <p className="mt-2 text-muted">{body}</p> : null}
    </section>
  );
}

export function ErrorState({ onRetry }: { onRetry?: () => void }) {
  return (
    <section role="alert" className="rounded-panel border border-border bg-surface p-6 text-center">
      <h2>{s.errorTitle}</h2>
      <p className="mt-2 text-muted">{s.errorBody}</p>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 min-h-11 rounded-full bg-brand px-6 font-semibold text-on-brand"
        >
          {s.tryAgain}
        </button>
      ) : null}
    </section>
  );
}

export function HomeLink() {
  return (
    <Link
      to="/"
      className="mt-4 inline-flex min-h-11 items-center font-semibold text-brand underline"
    >
      {s.goHome}
    </Link>
  );
}
