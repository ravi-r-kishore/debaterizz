// Hooks the autosaver (autosave.ts) to a dossier draft, so a student never loses work: it saves while
// they type, retries when the connection comes back, and keeps a browser backup it can offer back.
import { useEffect, useMemo, useState } from 'react';
import { Autosaver, readBackup, type DraftPayload, type SaveStatus } from './autosave';
import { saveDraft } from './drafts';

/**
 * Wires an Autosaver to a draft: retries as soon as the browser says it is back online, and tries
 * once more when the tab is hidden or closed. `restored` is a browser backup newer than what the
 * server had (the editor should offer it back to the student).
 */
export function useAutosave(dossierId: string, serverUpdatedAt: string | null) {
  const [status, setStatus] = useState<SaveStatus>({ kind: 'idle' });
  const saver = useMemo(
    () =>
      new Autosaver({
        dossierId,
        save: (p) => saveDraft(dossierId, p),
        store: window.localStorage,
        onStatus: setStatus,
      }),
    [dossierId],
  );

  useEffect(() => {
    const retry = () => void saver.flush();
    const onHide = () => {
      if (document.visibilityState === 'hidden') retry();
    };
    window.addEventListener('online', retry);
    window.addEventListener('pagehide', retry);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      window.removeEventListener('online', retry);
      window.removeEventListener('pagehide', retry);
      document.removeEventListener('visibilitychange', onHide);
      saver.dispose();
    };
  }, [saver]);

  const backup = readBackup(window.localStorage, dossierId);
  const restored: DraftPayload | null =
    backup && (!serverUpdatedAt || backup.at > Date.parse(serverUpdatedAt)) ? backup.payload : null;

  return { saver, status, restored };
}
