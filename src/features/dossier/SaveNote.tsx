// View: the small "Saved" status note under the editor.
import type { SaveStatus } from './autosave';
import { saveStrings as t } from './saveStrings';

/** The small "Saved" note under the editor. A polite live region so screen readers hear changes. */
export function SaveNote({ status }: { status: SaveStatus }) {
  let text = '';
  if (status.kind === 'saving') text = t.saving;
  else if (status.kind === 'saved') text = t.saved(new Date(status.at));
  else if (status.kind === 'waiting') text = t.waiting;
  else if (status.kind === 'rejected') text = t.rejected;
  return (
    <p role="status" aria-live="polite" className="text-muted">
      {text}
    </p>
  );
}
