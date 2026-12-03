import { describe, expect, it, vi } from 'vitest';
import { agreePercent, batcher, castVote, closeVoting, failureFor, fetchSummary, listenPoll, parseSummary } from './debatePoll';

const open = { closed: false, before: { prop: 2, opp: 1 }, after: null, shift: { to_opp: 1, to_prop: 0, stayed: 2 }, mine_before: 'prop', mine_after: null };

describe('parseSummary', () => {
  it('never shows the shift while voting is open, even if the server sent it', () => {
    const s = parseSummary(open);
    expect(s?.shift).toBeNull();
    expect(s?.before).toEqual({ prop: 2, opp: 1 });
    expect(s?.mine_before).toBe('prop');
  });
  it('shows the shift once closed', () => {
    expect(parseSummary({ ...open, closed: true })?.shift).toEqual({ to_opp: 1, to_prop: 0, stayed: 2 });
  });
  it('rejects junk', () => {
    expect(parseSummary(null)).toBeNull();
    expect(parseSummary({ closed: 'yes' })).toBeNull();
    expect(parseSummary({ closed: false, before: { prop: -1, opp: 2 } })?.before).toBeNull();
  });
});

describe('agreePercent', () => {
  it('rounds and handles empty', () => {
    expect(agreePercent({ prop: 2, opp: 1 })).toBe(67);
    expect(agreePercent({ prop: 0, opp: 0 })).toBeNull();
    expect(agreePercent(null)).toBeNull();
  });
});

describe('failureFor and wrappers', () => {
  it('maps errors', () => {
    expect(failureFor({ code: '42501' })).toBe('refused');
    expect(failureFor({ code: 'P0001', message: 'you have already voted' })).toBe('already');
    expect(failureFor({ code: 'P0001', message: 'voting is closed' })).toBe('notNow');
    expect(failureFor({ code: 'XX000' })).toBe('error');
  });
  it('calls the right functions', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: { ...open, closed: true }, error: null });
    expect(await castVote('d1', 'before', 'prop', { rpc } as never)).toEqual({ ok: true });
    expect(rpc).toHaveBeenCalledWith('debate_poll_cast', { p_debate: 'd1', p_phase: 'before', p_vote: 'prop' });
    expect(await closeVoting('d1', { rpc } as never)).toEqual({ ok: true });
    expect((await fetchSummary('d1', { rpc } as never)).closed).toBe(true);
    const bad = { rpc: vi.fn().mockResolvedValue({ data: null, error: { code: 'P0001', message: 'you have already voted' } }) } as never;
    expect(await castVote('d1', 'before', 'opp', bad)).toEqual({ ok: false, reason: 'already' });
  });
});

describe('batcher', () => {
  it('shows the first value at once and then at most one per window, newest wins', () => {
    vi.useFakeTimers();
    let t = 0;
    const shown: number[] = [];
    const b = batcher<number>((v) => shown.push(v), 5000, () => t, { set: setTimeout, clear: clearTimeout });
    b.push(1);
    t = 1000;
    b.push(2);
    t = 2000;
    b.push(3);
    expect(shown).toEqual([1]);
    t = 5000;
    vi.advanceTimersByTime(4000);
    expect(shown).toEqual([1, 3]);
    b.stop();
    vi.useRealTimers();
  });
});

describe('listenPoll', () => {
  it('passes counts for this debate only and stops', () => {
    let cb: (m: { payload: unknown }) => void = () => undefined;
    const ch = {
      on: (_t: 'broadcast', _f: { event: string }, c: (m: { payload: unknown }) => void) => {
        cb = c;
        return ch;
      },
      subscribe: vi.fn(),
    };
    const removeChannel = vi.fn();
    const got: unknown[] = [];
    const stop = listenPoll('d1', (s) => got.push(s), undefined, { channel: () => ch, removeChannel } as never);
    cb({ payload: { ...open, debate_id: 'other' } });
    cb({ payload: { ...open, debate_id: 'd1' } });
    expect(got).toHaveLength(1);
    stop();
    expect(removeChannel).toHaveBeenCalled();
  });
});
