// T-066: when the timer is read out to screen readers: every minute, at 30 seconds, at 10 seconds, and at zero.
// The digits on screen are hidden from assistive technology so they are not read every second.
import { roomStrings as s } from './strings';

const MAX_SECONDS = 60 * 60;

function isMark(sec: number): boolean {
  return sec === 0 || sec === 10 || sec === 30 || (sec > 0 && sec % 60 === 0 && sec <= MAX_SECONDS);
}

function say(sec: number): string {
  if (sec === 0) return s.timeUp;
  if (sec < 60) return s.secondsLeft(sec);
  return s.minutesLeft(sec / 60);
}

/**
 * Compares the previous and current time left. Returns the words to announce if a mark was crossed
 * between the two, otherwise null. Seconds are rounded up, so "30 seconds" is said as 30 begins.
 */
export function announcement(prevRemainingMs: number | null, remainingMs: number): string | null {
  if (prevRemainingMs === null) return null;
  const prev = Math.ceil(prevRemainingMs / 1000);
  const now = Math.ceil(remainingMs / 1000);
  if (now >= prev) return null;
  for (let sec = now; sec < prev; sec++) {
    if (isMark(sec)) return say(sec);
  }
  return null;
}

export function formatClock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}
