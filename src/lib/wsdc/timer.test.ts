import { describe, expect, it } from 'vitest';
import { PRESETS, speechOrder } from './presets';
import { createTimer, elapsedMs, nextSpeech, pause, resetSpeech, resume, start, view } from './timer';

const S = 1000;
const MIN = 60 * S;

describe('presets and speech order', () => {
  it('standard is 5 and 3 minutes, short is 4 and 2, total 36 and 28 minutes', () => {
    expect(PRESETS.standard).toMatchObject({ substantiveMs: 5 * MIN, replyMs: 3 * MIN });
    expect(PRESETS.short).toMatchObject({ substantiveMs: 4 * MIN, replyMs: 2 * MIN });
    const total = (p: 'standard' | 'short') => speechOrder(p).reduce((n, s) => n + s.durationMs, 0);
    expect(total('standard')).toBe(36 * MIN);
    expect(total('short')).toBe(28 * MIN);
  });

  it('runs P1 O1 P2 O2 P3 O3 then replies with Opposition first', () => {
    const order = speechOrder('standard').map((s) => `${s.side}${s.kind === 'reply' ? 'R' : s.position}`);
    expect(order).toEqual(['prop1', 'opp1', 'prop2', 'opp2', 'prop3', 'opp3', 'oppR', 'propR']);
  });

  it('protected time is 60 s for 5-minute speeches and 30 s for shorter ones', () => {
    expect(PRESETS.standard.protectedMs).toBe(60 * S);
    expect(PRESETS.short.protectedMs).toBe(30 * S);
  });
});

describe('state machine', () => {
  it('starts idle on the first speech with nothing elapsed', () => {
    const t = createTimer('standard');
    expect(t.status).toBe('idle');
    expect(t.index).toBe(0);
    expect(elapsedMs(t, 5000)).toBe(0);
  });

  it('start, pause and resume add up only the running time', () => {
    let t = start(createTimer('standard'), 1000);
    expect(t.status).toBe('running');
    expect(elapsedMs(t, 11_000)).toBe(10_000);
    t = pause(t, 11_000);
    expect(t.status).toBe('paused');
    expect(elapsedMs(t, 99_000)).toBe(10_000);
    t = resume(t, 99_000);
    expect(t.status).toBe('running');
    expect(elapsedMs(t, 104_000)).toBe(15_000);
  });

  it('ignores transitions that make no sense', () => {
    const idle = createTimer('standard');
    expect(pause(idle, 0)).toBe(idle);
    expect(resume(idle, 0)).toBe(idle);
    const running = start(idle, 0);
    expect(start(running, 5)).toBe(running);
    expect(resume(running, 5)).toBe(running);
    const paused = pause(running, 10);
    expect(pause(paused, 20)).toBe(paused);
    expect(start(paused, 20)).toBe(paused);
  });

  it('next moves to the next speech, idle and at zero', () => {
    let t = start(createTimer('standard'), 0);
    t = nextSpeech(t);
    expect(t).toMatchObject({ status: 'idle', index: 1 });
    expect(elapsedMs(t, 500_000)).toBe(0);
  });

  it('next works from paused and from idle', () => {
    const paused = pause(start(createTimer('short'), 0), 5000);
    expect(nextSpeech(paused).index).toBe(1);
    expect(nextSpeech(createTimer('short')).index).toBe(1);
  });

  it('finishes after the last speech and then ignores everything', () => {
    let t = createTimer('short');
    for (let i = 0; i < 8; i++) t = nextSpeech(t);
    expect(t.status).toBe('finished');
    expect(start(t, 1)).toBe(t);
    expect(nextSpeech(t)).toBe(t);
    expect(resetSpeech(t)).toBe(t);
    expect(view(t, 1).speech).toBeNull();
  });

  it('reset puts the current speech back to zero and idle', () => {
    const t = resetSpeech(pause(start(createTimer('standard'), 0), 30_000));
    expect(t).toMatchObject({ status: 'idle', index: 0 });
    expect(elapsedMs(t, 99_000)).toBe(0);
  });

  it('a clock that goes backwards never gives negative time', () => {
    const t = start(createTimer('standard'), 10_000);
    expect(elapsedMs(t, 5000)).toBe(0);
  });
});

describe('view: remaining, protected time, overrun', () => {
  const at = (ms: number, preset: 'standard' | 'short' = 'standard') => view(start(createTimer(preset), 0), ms);

  it('counts down and reports the speech', () => {
    const v = at(100 * S);
    expect(v.remainingMs).toBe(200 * S);
    expect(v.overrunMs).toBe(0);
    expect(v.speech).toMatchObject({ side: 'prop', position: 1, kind: 'substantive' });
  });

  it('first minute is protected, then POIs open, last minute is protected', () => {
    expect(at(0).phase).toBe('protected-start');
    expect(at(59_999).poiAllowed).toBe(false);
    expect(at(60 * S).phase).toBe('poi-open');
    expect(at(60 * S).poiAllowed).toBe(true);
    expect(at(239_999).poiAllowed).toBe(true);
    expect(at(240 * S).phase).toBe('protected-end');
    expect(at(299_999).poiAllowed).toBe(false);
  });

  it('short preset protects 30 seconds each end', () => {
    expect(at(29_999, 'short').phase).toBe('protected-start');
    expect(at(30 * S, 'short').phase).toBe('poi-open');
    expect(at(210 * S, 'short').phase).toBe('protected-end');
  });

  it('a different protected time can be set per debate, including none', () => {
    const none = view(start(createTimer('standard', { protectedMs: 0 }), 0), 0);
    expect(none.phase).toBe('poi-open');
    const long = view(start(createTimer('standard', { protectedMs: 90 * S }), 0), 80 * S);
    expect(long.phase).toBe('protected-start');
  });

  it('protected time too big for the speech is cut so the two ends never overlap', () => {
    const t = createTimer('short', { protectedMs: 10 * MIN });
    expect(t.protectedMs).toBeLessThanOrEqual(2 * MIN);
    expect(t.protectedMs).toBeGreaterThanOrEqual(0);
  });

  it('replies never allow POIs', () => {
    let t = createTimer('standard');
    for (let i = 0; i < 6; i++) t = nextSpeech(t);
    const v = view(start(t, 0), 90 * S);
    expect(v.speech).toMatchObject({ side: 'opp', kind: 'reply' });
    expect(v.poiAllowed).toBe(false);
    expect(v.phase).toBe('none');
    expect(v.remainingMs).toBe(90 * S);
  });

  it('overrun is reported, never stops the clock, and shows zero remaining', () => {
    const v = at(310 * S);
    expect(v.remainingMs).toBe(0);
    expect(v.overrunMs).toBe(10 * S);
    expect(v.phase).toBe('overrun');
    expect(v.poiAllowed).toBe(false);
    expect(at(400 * S).overrunMs).toBe(100 * S);
  });

  it('overrun keeps growing after pause and resume', () => {
    let t = start(createTimer('standard'), 0);
    t = pause(t, 320 * S);
    t = resume(t, 500 * S);
    expect(view(t, 510 * S).overrunMs).toBe(30 * S);
  });

  it('idle shows full time and no phase', () => {
    const v = view(createTimer('standard'), 0);
    expect(v.remainingMs).toBe(300 * S);
    expect(v.phase).toBe('idle');
    expect(v.poiAllowed).toBe(false);
  });
});
