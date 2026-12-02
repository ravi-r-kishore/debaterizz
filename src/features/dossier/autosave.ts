/**
 * Autosave for dossier drafts (PRD 5.3, "Never lose work"). Every change is written to a browser
 * backup straight away, then saved to the server after a short pause. If the save fails (offline,
 * server down) the text stays dirty in the backup and is retried, so closing the tab loses nothing.
 */
export interface DraftPayload {
  body_md: string;
  side: 'proposition' | 'opposition' | 'both';
  level: 'junior' | 'senior';
}

export type SaveStatus =
  | { kind: 'idle' }
  | { kind: 'saving' }
  | { kind: 'saved'; at: number }
  | { kind: 'waiting' } // not saved yet; kept in this browser and will retry
  | { kind: 'rejected'; reason: string }; // the server said no (limits); retrying will not help

type BackupStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export interface AutosaverOptions {
  dossierId: string;
  save: (p: DraftPayload) => Promise<void>;
  store: BackupStore;
  onStatus: (s: SaveStatus) => void;
  now?: () => number;
  delayMs?: number;
  retryMs?: number;
}

interface Backup {
  payload: DraftPayload;
  at: number;
}

export const backupKey = (id: string) => `debaterizz:dossier-backup:${id}`;

export function readBackup(store: BackupStore, id: string): Backup | null {
  try {
    const raw = store.getItem(backupKey(id));
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<Backup>;
    if (!v.payload || typeof v.payload.body_md !== 'string' || typeof v.at !== 'number') return null;
    return v as Backup;
  } catch {
    return null;
  }
}

/** True when the server error is a rule (size, links, 10-draft cap) rather than a lost connection. */
export function isRuleError(e: unknown): boolean {
  const code = (e as { code?: string } | null)?.code;
  return code === '23514' || code === 'P0001' || code === '42501';
}

export class Autosaver {
  private timer: ReturnType<typeof setTimeout> | undefined;
  private latest: DraftPayload | null = null;
  private dirty = false;
  private inFlight = false;
  private readonly now: () => number;
  private readonly delayMs: number;
  private readonly retryMs: number;

  constructor(private readonly o: AutosaverOptions) {
    this.now = o.now ?? Date.now;
    this.delayMs = o.delayMs ?? 3000;
    this.retryMs = o.retryMs ?? 15000;
  }

  change(p: DraftPayload): void {
    this.latest = p;
    this.dirty = true;
    try {
      this.o.store.setItem(backupKey(this.o.dossierId), JSON.stringify({ payload: p, at: this.now() }));
    } catch {
      // Storage full or blocked: the server save below is still tried.
    }
    this.schedule(this.delayMs);
  }

  /** Save now (used on Next, on leaving the page, and when the connection comes back). */
  async flush(): Promise<void> {
    clearTimeout(this.timer);
    if (!this.dirty || !this.latest || this.inFlight) return;
    const sent = this.latest;
    this.inFlight = true;
    this.o.onStatus({ kind: 'saving' });
    try {
      await this.o.save(sent);
      this.inFlight = false;
      if (this.latest === sent) {
        this.dirty = false;
        this.o.store.removeItem(backupKey(this.o.dossierId));
        this.o.onStatus({ kind: 'saved', at: this.now() });
      } else {
        await this.flush(); // typed while saving
      }
    } catch (e) {
      this.inFlight = false;
      if (isRuleError(e)) {
        this.o.onStatus({ kind: 'rejected', reason: (e as { message?: string }).message ?? '' });
      } else {
        this.o.onStatus({ kind: 'waiting' });
        this.schedule(this.retryMs);
      }
    }
  }

  get hasUnsaved(): boolean {
    return this.dirty;
  }

  dispose(): void {
    clearTimeout(this.timer);
  }

  private schedule(ms: number): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), ms);
  }
}
