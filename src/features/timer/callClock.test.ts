import { describe, expect, it, vi } from 'vitest';
import { callClockStrings, callView, fetchCallClock, parseCallClock, setCallClock, type CallClockServer } from './callClock';

const MIN = 60_000;
const T0 = 1_000_000_000;
const running: CallClockServer = { running: true, started_at_ms: T0, server_now_ms: T0 };

describe('callView with a mocked clock', () => {
  it('is idle before the call starts', () => {
    const v = callView({ running: false, started_at_ms: null, server_now_ms: T0 }, 0, T0 + 99 * MIN);
    expect(v.level).toBe('idle');
    expect(v.message).toBeNull();
  });
  it('is ok before 50 minutes', () => {
    expect(callView(running, 0, T0 + 49 * MIN + 59_000).level).toBe('ok');
  });
  it('warns at 50 minutes', () => {
    const v = callView(running, 0, T0 + 50 * MIN);
    expect(v.level).toBe('warn');
    expect(v.message).toBe(callClockStrings.warn);
    expect(v.remainingMs).toBe(10 * MIN);
  });
  it('warns again at 55 minutes', () => {
    const v = callView(running, 0, T0 + 55 * MIN);
    expect(v.level).toBe('final');
    expect(v.remainingMs).toBe(5 * MIN);
  });
  it('says the call has ended at 60 minutes', () => {
    const v = callView(running, 0, T0 + 61 * MIN);
    expect(v.level).toBe('ended');
    expect(v.remainingMs).toBe(0);
  });
  it('corrects for a browser clock that is 5 minutes fast', () => {
    expect(callView(running, 5 * MIN, T0 + 5 * MIN + 50 * MIN).level).toBe('warn');
    expect(callView(running, 5 * MIN, T0 + 5 * MIN + 49 * MIN).level).toBe('ok');
  });
  it('never goes negative', () => {
    expect(callView(running, 0, T0 - 5000).elapsedMs).toBe(0);
  });
});

describe('parseCallClock', () => {
  it('rejects bad replies', () => {
    expect(parseCallClock(null)).toBeNull();
    expect(parseCallClock({ running: true, started_at_ms: null, server_now_ms: 1 })).toBeNull();
    expect(parseCallClock({ running: 'yes', started_at_ms: 1, server_now_ms: 1 })).toBeNull();
    expect(parseCallClock(running)).toEqual(running);
  });
});

describe('rpc wrappers', () => {
  it('fetchCallClock returns an offset', async () => {
    const t = [100, 300];
    const db = { rpc: vi.fn().mockResolvedValue({ data: { ...running, server_now_ms: 150 }, error: null }) };
    const r = await fetchCallClock('d1', db as never, () => t.shift() as number);
    expect(db.rpc).toHaveBeenCalledWith('get_call_clock', { p_debate: 'd1' });
    expect(r.offsetMs).toBe(50);
  });
  it('setCallClock maps errors', async () => {
    const mk = (code: string) => ({ rpc: vi.fn().mockResolvedValue({ data: null, error: { code } }) }) as never;
    expect((await setCallClock('d1', 'start', mk('42501'))).result).toBe('refused');
    expect((await setCallClock('d1', 'start', mk('P0001'))).result).toBe('closed');
    expect((await setCallClock('d1', 'start', mk('XX'))).result).toBe('error');
    const ok = { rpc: vi.fn().mockResolvedValue({ data: running, error: null }) } as never;
    expect((await setCallClock('d1', 'start', ok)).result).toBe('ok');
  });
});
