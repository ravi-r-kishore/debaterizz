import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { Autosaver, backupKey, readBackup, type DraftPayload, type SaveStatus } from './autosave';
import { SaveNote } from './SaveNote';

const P = (t: string): DraftPayload => ({ body_md: t, side: 'both', level: 'junior' });

function memoryStore() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    m,
  };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  cleanup();
});

function make(save: (p: DraftPayload) => Promise<void>, store = memoryStore()) {
  const statuses: SaveStatus[] = [];
  const a = new Autosaver({ dossierId: 'd1', save, store, onStatus: (s) => statuses.push(s), now: () => 1000 });
  return { a, store, statuses };
}

describe('Autosaver', () => {
  it('backs up at once, saves after a pause, then clears the backup', async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    const { a, store, statuses } = make(save);
    a.change(P('hello'));
    expect(readBackup(store, 'd1')?.payload.body_md).toBe('hello');
    expect(save).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(3000);
    expect(save).toHaveBeenCalledTimes(1);
    expect(statuses.at(-1)).toEqual({ kind: 'saved', at: 1000 });
    expect(store.getItem(backupKey('d1'))).toBeNull();
  });

  it('saves only the last text after quick typing', async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    const { a } = make(save);
    a.change(P('a'));
    await vi.advanceTimersByTimeAsync(1000);
    a.change(P('ab'));
    await vi.advanceTimersByTimeAsync(3000);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(P('ab'));
  });

  it('offline: keeps the text in the backup, says so, and saves when the connection returns', async () => {
    const save = vi.fn().mockRejectedValueOnce(new TypeError('Failed to fetch')).mockResolvedValue(undefined);
    const { a, store, statuses } = make(save);
    a.change(P('written offline'));
    await vi.advanceTimersByTimeAsync(3000);
    expect(statuses.at(-1)).toEqual({ kind: 'waiting' });
    expect(a.hasUnsaved).toBe(true);
    // The tab is closed here: a new page load finds the backup.
    expect(readBackup(store, 'd1')?.payload.body_md).toBe('written offline');
    await vi.advanceTimersByTimeAsync(15000);
    expect(save).toHaveBeenCalledTimes(2);
    expect(statuses.at(-1)?.kind).toBe('saved');
    expect(store.getItem(backupKey('d1'))).toBeNull();
  });

  it('keeps the backup and stops retrying when the server refuses on a rule', async () => {
    const save = vi.fn().mockRejectedValue({ code: '23514', message: 'too long' });
    const { a, store, statuses } = make(save);
    a.change(P('x'));
    await vi.advanceTimersByTimeAsync(3000);
    expect(statuses.at(-1)?.kind).toBe('rejected');
    await vi.advanceTimersByTimeAsync(60000);
    expect(save).toHaveBeenCalledTimes(1);
    expect(readBackup(store, 'd1')?.payload.body_md).toBe('x');
  });

  it('typing during a save is saved next and never dropped', async () => {
    let release: () => void = () => undefined;
    const save = vi
      .fn()
      .mockImplementationOnce(() => new Promise<void>((r) => (release = r)))
      .mockResolvedValue(undefined);
    const { a, store } = make(save);
    a.change(P('one'));
    const first = a.flush();
    a.change(P('one two'));
    release();
    await first;
    await vi.advanceTimersByTimeAsync(3000);
    expect(save).toHaveBeenLastCalledWith(P('one two'));
    expect(store.getItem(backupKey('d1'))).toBeNull();
  });

  it('ignores a corrupt backup', () => {
    const store = memoryStore();
    store.setItem(backupKey('d1'), '{not json');
    expect(readBackup(store, 'd1')).toBeNull();
  });
});

describe('SaveNote', () => {
  it('says what is happening in a polite status region', () => {
    const { rerender } = render(<SaveNote status={{ kind: 'saved', at: 0 }} />);
    expect(screen.getByRole('status').textContent).toMatch(/^Saved at/);
    rerender(<SaveNote status={{ kind: 'waiting' }} />);
    expect(screen.getByRole('status').textContent).toContain('kept in this browser');
  });
});
