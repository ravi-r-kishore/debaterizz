import { describe, expect, it, vi } from 'vitest';
import {
  clockOffset,
  controlTimer,
  fetchTimer,
  listenTimer,
  localView,
  parseServerTimer,
  toTimerState,
  type ServerTimer,
} from './sharedTimer';

const base: ServerTimer = {
  debate_id: 'd1',
  preset: 'standard',
  status: 'running',
  index: 0,
  elapsed_ms: 0,
  started_at_ms: 1_000_000,
  server_now_ms: 1_010_000,
};

describe('parseServerTimer', () => {
  it('accepts a good reply and rejects bad ones', () => {
    expect(parseServerTimer(base)).toEqual(base);
    expect(parseServerTimer(null)).toBeNull();
    expect(parseServerTimer({ ...base, status: 'dancing' })).toBeNull();
    expect(parseServerTimer({ ...base, preset: 'long' })).toBeNull();
    expect(parseServerTimer({ ...base, index: 'x' })).toBeNull();
    expect(parseServerTimer({ ...base, started_at_ms: 'x' })).toBeNull();
    expect(parseServerTimer({ ...base, started_at_ms: null })).not.toBeNull();
  });
});

describe('clock offset', () => {
  it('is zero when clocks agree and the round trip is symmetric', () => {
    expect(clockOffset(1_000_050, 1_000_000, 1_000_100)).toBe(0);
  });
  it('is positive when this browser is ahead', () => {
    expect(clockOffset(1_000_050, 1_005_000, 1_005_100)).toBe(5000);
  });
});

describe('two browsers with different clocks agree within a second', () => {
  it('shows the same time left', () => {
    const serverTime = 1_070_000; // 70 s after the start
    const aheadBy = 5000; // browser A's clock is 5 s fast
    const behindBy = -3000; // browser B's is 3 s slow
    const a = localView(base, aheadBy, 60_000, serverTime + aheadBy);
    const b = localView(base, behindBy, 60_000, serverTime + behindBy);
    expect(Math.abs(a.remainingMs - b.remainingMs)).toBeLessThan(1000);
    expect(a.remainingMs).toBe(230_000);
  });
  it('does not move while paused', () => {
    const paused: ServerTimer = { ...base, status: 'paused', started_at_ms: null, elapsed_ms: 40_000 };
    expect(localView(paused, 0, 60_000, 9_999_999).remainingMs).toBe(260_000);
    expect(toTimerState(paused, 123, 60_000).startedAt).toBeNull();
  });
});

describe('rpc wrappers', () => {
  it('fetchTimer returns the state and an offset', async () => {
    const times = [1_000_000, 1_000_100];
    const db = { rpc: vi.fn().mockResolvedValue({ data: { ...base, server_now_ms: 1_000_050 }, error: null }) };
    const r = await fetchTimer('d1', db, () => times.shift() as number);
    expect(db.rpc).toHaveBeenCalledWith('get_timer', { p_debate: 'd1' });
    expect(r.offsetMs).toBe(0);
  });
  it('controlTimer maps errors to plain results', async () => {
    const mk = (code: string) => ({ rpc: vi.fn().mockResolvedValue({ data: null, error: { code } }) });
    expect((await controlTimer('d1', 'start', null, mk('42501') as never)).result).toBe('refused');
    expect((await controlTimer('d1', 'start', null, mk('P0001') as never)).result).toBe('closed');
    expect((await controlTimer('d1', 'start', null, mk('XX000') as never)).result).toBe('error');
  });
  it('controlTimer passes the action', async () => {
    const db = { rpc: vi.fn().mockResolvedValue({ data: base, error: null }) };
    const r = await controlTimer('d1', 'pause', null, db as never, () => 1_010_000);
    expect(db.rpc).toHaveBeenCalledWith('timer_control', { p_debate: 'd1', p_action: 'pause', p_preset: null });
    expect(r.result).toBe('ok');
  });
});

describe('listenTimer', () => {
  it('uses a private channel, ignores bad or foreign messages, and stops', () => {
    let cb: (m: { payload: unknown }) => void = () => undefined;
    const channelObj = { subscribe: vi.fn().mockReturnValue('sub') };
    const chan = { on: vi.fn((_t: string, _f: unknown, f: typeof cb) => { cb = f; return channelObj; }) };
    const db = { channel: vi.fn().mockReturnValue(chan), removeChannel: vi.fn() };
    const got: ServerTimer[] = [];
    const stop = listenTimer('d1', (t) => got.push(t), undefined, db as never, () => 5);
    expect(db.channel).toHaveBeenCalledWith('debate:d1:timer', { config: { private: true } });
    cb({ payload: base });
    cb({ payload: { ...base, debate_id: 'other' } });
    cb({ payload: 'junk' });
    expect(got).toHaveLength(1);
    stop();
    expect(db.removeChannel).toHaveBeenCalled();
  });
});
