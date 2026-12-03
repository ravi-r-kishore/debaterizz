// T-060: timer state machine as pure functions. Time is always passed in (`now`, in ms), so the same
// code can run on the server state and in each browser. Invalid transitions return the same object.
import { PRESETS, speechOrder, type PresetName, type Speech } from './presets';

export type TimerStatus = 'idle' | 'running' | 'paused' | 'finished';

export type TimerState = {
  preset: PresetName;
  protectedMs: number;
  /** Which speech, 0 to 7. 8 means the debate is finished. */
  index: number;
  status: TimerStatus;
  /** Time counted before the current run began. */
  elapsedBeforeMs: number;
  /** When the current run began (only while running). */
  startedAt: number | null;
};

export function createTimer(preset: PresetName, opts: { protectedMs?: number } = {}): TimerState {
  const shortest = Math.min(...speechOrder(preset).filter((s) => s.kind === 'substantive').map((s) => s.durationMs));
  const wanted = opts.protectedMs ?? PRESETS[preset].protectedMs;
  // Both ends together can never be longer than the speech.
  const protectedMs = Math.max(0, Math.min(Math.floor(wanted), Math.floor(shortest / 2)));
  return { preset, protectedMs, index: 0, status: 'idle', elapsedBeforeMs: 0, startedAt: null };
}

export function currentSpeech(t: TimerState): Speech | null {
  return speechOrder(t.preset)[t.index] ?? null;
}

export function elapsedMs(t: TimerState, now: number): number {
  const running = t.status === 'running' && t.startedAt !== null ? Math.max(0, now - t.startedAt) : 0;
  return t.elapsedBeforeMs + running;
}

export function start(t: TimerState, now: number): TimerState {
  if (t.status !== 'idle') return t;
  return { ...t, status: 'running', startedAt: now, elapsedBeforeMs: 0 };
}

export function pause(t: TimerState, now: number): TimerState {
  if (t.status !== 'running') return t;
  return { ...t, status: 'paused', elapsedBeforeMs: elapsedMs(t, now), startedAt: null };
}

export function resume(t: TimerState, now: number): TimerState {
  if (t.status !== 'paused') return t;
  return { ...t, status: 'running', startedAt: now };
}

/** Moves to the next speech (idle, at zero), or finishes after the last one. */
export function nextSpeech(t: TimerState): TimerState {
  if (t.status === 'finished') return t;
  const index = t.index + 1;
  const done = index >= speechOrder(t.preset).length;
  return { ...t, index, status: done ? 'finished' : 'idle', elapsedBeforeMs: 0, startedAt: null };
}

/** Puts the current speech back to zero. */
export function resetSpeech(t: TimerState): TimerState {
  if (t.status === 'finished') return t;
  return { ...t, status: 'idle', elapsedBeforeMs: 0, startedAt: null };
}

export type Phase = 'idle' | 'protected-start' | 'poi-open' | 'protected-end' | 'overrun' | 'none' | 'finished';

export type TimerView = {
  speech: Speech | null;
  remainingMs: number;
  overrunMs: number;
  phase: Phase;
  poiAllowed: boolean;
};

export function view(t: TimerState, now: number): TimerView {
  const speech = currentSpeech(t);
  if (!speech) return { speech: null, remainingMs: 0, overrunMs: 0, phase: 'finished', poiAllowed: false };
  const elapsed = elapsedMs(t, now);
  const remainingMs = Math.max(0, speech.durationMs - elapsed);
  const overrunMs = Math.max(0, elapsed - speech.durationMs);
  let phase: Phase;
  if (t.status === 'idle') phase = 'idle';
  else if (overrunMs > 0) phase = 'overrun';
  else if (speech.kind === 'reply') phase = 'none';
  else if (elapsed < t.protectedMs) phase = 'protected-start';
  else if (elapsed >= speech.durationMs - t.protectedMs && t.protectedMs > 0) phase = 'protected-end';
  else phase = 'poi-open';
  return { speech, remainingMs, overrunMs, phase, poiAllowed: phase === 'poi-open' && t.status === 'running' };
}
