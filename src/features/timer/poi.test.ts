import { describe, expect, it, vi } from 'vitest';
import { answerPoi, askPoi, failureFor, fetchQueue, isPoiShortcut, listenQueue, parseQueue } from './poi';

const item = { id: 'q1', kind: 'poi', status: 'waiting', at: 'x', from_id: 'a', from_name: 'Asha', to_id: 'b', to_name: 'Ben' };

describe('parseQueue', () => {
  it('keeps good rows and drops bad ones', () => {
    expect(parseQueue([item, { id: 1 }, null, { ...item, status: 'accepted' }])).toEqual([item]);
    expect(parseQueue('nope')).toEqual([]);
  });
});

describe('failureFor', () => {
  it('tells the cases apart', () => {
    expect(failureFor({ code: '42501' })).toBe('refused');
    expect(failureFor({ code: 'P0001', message: 'too soon since your last request' })).toBe('tooSoon');
    expect(failureFor({ code: 'P0001', message: 'you already have a request open' })).toBe('alreadyOpen');
    expect(failureFor({ code: 'P0001', message: 'POIs come from the other team' })).toBe('notYourTeam');
    expect(failureFor({ code: 'P0001', message: 'no POIs in protected time' })).toBe('notNow');
    expect(failureFor({ code: 'P0001', message: 'that request is already closed' })).toBe('closed');
    expect(failureFor({ code: 'XX000' })).toBe('error');
  });
});

describe('rpc wrappers', () => {
  it('calls the right functions', async () => {
    const db = { rpc: vi.fn().mockResolvedValue({ data: [item], error: null }) } as never;
    expect(await askPoi('d1', 'poi', db)).toEqual({ ok: true });
    expect(await answerPoi('q1', 'accept', db)).toEqual({ ok: true });
    expect(await fetchQueue('d1', db)).toEqual([item]);
    const rpc = (db as unknown as { rpc: ReturnType<typeof vi.fn> }).rpc;
    expect(rpc).toHaveBeenCalledWith('poi_request', { p_debate: 'd1', p_kind: 'poi' });
    expect(rpc).toHaveBeenCalledWith('poi_respond', { p_id: 'q1', p_action: 'accept' });
  });
  it('reports a refusal', async () => {
    const db = { rpc: vi.fn().mockResolvedValue({ data: null, error: { code: '42501', message: 'not allowed' } }) } as never;
    expect(await askPoi('d1', 'poi', db)).toEqual({ ok: false, reason: 'refused' });
  });
});

describe('listenQueue', () => {
  it('uses a private channel and ignores other debates', () => {
    let cb: (m: { payload: unknown }) => void = () => undefined;
    const chan = { on: vi.fn((_t: string, _f: unknown, f: typeof cb) => { cb = f; return { subscribe: vi.fn().mockReturnValue('s') }; }) };
    const db = { channel: vi.fn().mockReturnValue(chan), removeChannel: vi.fn() };
    const got: unknown[] = [];
    const stop = listenQueue('d1', (q) => got.push(q), undefined, db as never);
    expect(db.channel).toHaveBeenCalledWith('debate:d1:poi', { config: { private: true } });
    cb({ payload: { debate_id: 'd1', queue: [item] } });
    cb({ payload: { debate_id: 'other', queue: [item] } });
    cb({ payload: null });
    expect(got).toEqual([[item]]);
    stop();
    expect(db.removeChannel).toHaveBeenCalled();
  });
});

describe('isPoiShortcut', () => {
  it('fires on plain P only', () => {
    expect(isPoiShortcut({ key: 'p', target: { tagName: 'BODY' } })).toBe(true);
    expect(isPoiShortcut({ key: 'P' })).toBe(true);
    expect(isPoiShortcut({ key: 'p', ctrlKey: true })).toBe(false);
    expect(isPoiShortcut({ key: 'p', metaKey: true })).toBe(false);
    expect(isPoiShortcut({ key: 'x' })).toBe(false);
  });
  it('stays quiet while typing', () => {
    expect(isPoiShortcut({ key: 'p', target: { tagName: 'input' } })).toBe(false);
    expect(isPoiShortcut({ key: 'p', target: { tagName: 'TEXTAREA' } })).toBe(false);
    expect(isPoiShortcut({ key: 'p', target: { tagName: 'DIV', isContentEditable: true } })).toBe(false);
  });
});
