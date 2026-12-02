import { describe, expect, it, vi } from 'vitest';
import { formatIst, isoToIstInput, istInputToIso } from './ist';
import { cancelDebate, checkForm, scheduleDebate } from './schedule';

describe('IST times', () => {
  it('reads typed times as IST', () => {
    expect(istInputToIso('2026-12-10T17:00')).toBe('2026-12-10T11:30:00.000Z');
    expect(istInputToIso('2026-12-10T00:10')).toBe('2026-12-09T18:40:00.000Z');
  });
  it('rejects times that are not real', () => {
    expect(istInputToIso('2026-02-31T10:00')).toBeNull();
    expect(istInputToIso('2026-12-10T25:00')).toBeNull();
    expect(istInputToIso('tomorrow')).toBeNull();
  });
  it('round-trips', () => {
    expect(isoToIstInput('2026-12-10T11:30:00.000Z')).toBe('2026-12-10T17:00');
  });
  it('shows IST whatever the device zone', () => {
    const s = formatIst('2026-12-10T11:30:00.000Z');
    expect(s).toContain('IST');
    expect(s).toMatch(/5:00\s?pm/i);
    expect(s).toContain('10');
  });
});

const ok = { motionId: 'm', preset: 'standard', whenIst: '2030-01-01T17:00', judges: 3 };

describe('schedule form', () => {
  it('accepts a good form', () => expect(checkForm(ok)).toBeNull());
  it('refuses past time, bad preset, bad judges, no topic', () => {
    expect(checkForm({ ...ok, whenIst: '2020-01-01T17:00' })).toBe('bad_input');
    expect(checkForm({ ...ok, preset: 'wsdc' })).toBe('bad_input');
    expect(checkForm({ ...ok, judges: 0 })).toBe('bad_input');
    expect(checkForm({ ...ok, judges: 6 })).toBe('bad_input');
    expect(checkForm({ ...ok, motionId: '' })).toBe('bad_input');
  });
  it('sends the IST time as an instant and maps server errors', async () => {
    const rpc = vi.fn().mockResolvedValueOnce({ data: 'id1', error: null }).mockResolvedValueOnce({ data: null, error: { code: '42501' } });
    const db = { rpc } as never;
    expect(await scheduleDebate(db, ok)).toEqual({ result: 'ok', id: 'id1' });
    expect(rpc.mock.calls[0]?.[1].p_starts_at).toBe('2030-01-01T11:30:00.000Z');
    expect((await scheduleDebate(db, ok)).result).toBe('not_allowed');
  });
  it('does not call the server for an invalid form', async () => {
    const rpc = vi.fn();
    await scheduleDebate({ rpc } as never, { ...ok, judges: 0 });
    expect(rpc).not.toHaveBeenCalled();
  });
  it('maps a closed debate on cancel', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { code: 'P0001' } });
    expect(await cancelDebate({ rpc } as never, 'x')).toBe('closed');
  });
});
