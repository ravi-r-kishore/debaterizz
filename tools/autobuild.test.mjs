import { describe, it, expect } from 'vitest';
import { parseResetTime, looksLikeLimit, sleepUntil } from './autobuild.mjs';

const now = new Date('2026-12-03T19:00:00Z'); // 23:00 in Dubai

describe('autobuild: usage limit handling', () => {
  it('reads a time with a zone and rolls to tomorrow when it has passed', () => {
    const d = parseResetTime("You've hit your session limit · resets 3:45pm (Asia/Dubai)", now);
    expect(d.toISOString()).toBe('2026-12-04T11:45:00.000Z');
  });
  it('reads a weekly reset with a date', () => {
    const d = parseResetTime("You've hit your weekly limit · resets Dec 5, 3pm (Asia/Dubai)", now);
    expect(d.toISOString()).toBe('2026-12-05T11:00:00.000Z');
  });
  it('reads the older epoch format', () => {
    expect(parseResetTime('Claude AI usage limit reached|1796400000', now).getTime()).toBe(1796400000 * 1000);
  });
  it('returns null when there is no reset time', () => {
    expect(parseResetTime('all good', now)).toBeNull();
  });
  it('spots a limit notice at the end of a long run that exited 0', () => {
    const long = 'work '.repeat(600) + "\nYou've hit your session limit · resets 3am (Asia/Dubai)";
    expect(looksLikeLimit(long, 0)).toBe(true);
  });
  it('spots the "5-hour limit" wording and reads its reset time', () => {
    const msg = "You've hit your 5-hour limit \u00b7 resets 4:30am (Asia/Dubai)";
    expect(looksLikeLimit(msg, 1)).toBe(true);
    const r = parseResetTime(msg, new Date('2026-12-03T22:30:00Z'));
    expect(r.toISOString()).toBe('2026-12-04T00:30:00.000Z');
  });
  it('ignores a long run that only mentions limits in the middle', () => {
    const long = "We handle a usage limit reached case. " + 'work '.repeat(600) + '\nAUTOBUILD-STATUS: 3 finished';
    expect(looksLikeLimit(long, 0)).toBe(false);
  });
  it('sleepUntil returns at once when the time has already passed (computer woke late)', async () => {
    let t = 1_000_000;
    let paused = 0;
    await sleepUntil(500_000, () => {}, 60_000, () => t, async () => { paused++; });
    expect(paused).toBe(0);
  });
  it('sleepUntil follows the wall clock, not the number of timer ticks', async () => {
    let t = 0;
    let paused = 0;
    // each "pause" jumps the clock far ahead, as when a laptop sleeps
    await sleepUntil(3_600_000, () => {}, 60_000, () => t, async () => { paused++; t += 3_600_000; });
    expect(paused).toBe(1);
  });
});
