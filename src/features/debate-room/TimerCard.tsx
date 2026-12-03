import { useEffect, useRef, useState } from 'react';
import type { TimerView } from '../../lib/wsdc/timer';
import type { TimerAction } from '../timer/sharedTimer';
import { announcement, formatClock } from './announce';
import { roomStrings as s } from './strings';

export interface TimerCardProps {
  view: TimerView;
  status: 'idle' | 'running' | 'paused' | 'finished';
  index: number;
  total: number;
  canControl: boolean;
  callMessage: string | null;
  message: string | null;
  onControl: (a: TimerAction) => void;
}

export function TimerCard({ view, status, index, total, canControl, callMessage, message, onControl }: TimerCardProps) {
  const [spoken, setSpoken] = useState('');
  const prev = useRef<number | null>(null);
  const speechKey = `${index}:${status === 'idle' ? 'idle' : 'on'}`;
  const lastKey = useRef(speechKey);

  useEffect(() => {
    if (lastKey.current !== speechKey) {
      lastKey.current = speechKey;
      prev.current = null;
    }
    if (status === 'running') {
      const say = announcement(prev.current, view.remainingMs);
      if (say) setSpoken(say);
    }
    prev.current = view.remainingMs;
  }, [view.remainingMs, status, speechKey]);

  const speech = view.speech;
  const sideClass = speech?.side === 'prop' ? 'text-prop' : 'text-opp';
  const btn = 'min-h-11 rounded-full border border-border bg-surface px-4 font-semibold';
  const showOver = view.overrunMs > 0;
  return (
    <section aria-labelledby="timer-h" className="space-y-3 rounded-card border border-border bg-surface p-4">
      <h2 id="timer-h" className="text-lg">{s.timerTitle}</h2>
      {speech ? (
        <p className={`font-bold ${sideClass}`}>
          {s.speechName(speech.side, speech.kind, speech.position)}
          <span className="font-normal text-muted"> · {s.speechOf(index + 1, total)}</span>
        </p>
      ) : null}
      <p aria-hidden="true" className="tabular text-6xl font-bold md:text-7xl">
        {showOver ? `+${formatClock(view.overrunMs)}` : formatClock(view.remainingMs)}
      </p>
      <p className="text-muted">
        {status === 'paused' ? `${s.paused}. ` : ''}
        {s.phases[view.phase]}
        {showOver ? ` · ${s.overBy(formatClock(view.overrunMs))}` : ''}
      </p>
      {/* One polite voice for the timer: marks only, never every second. */}
      <p role="status" aria-live="polite" className="sr-only">
        {spoken}
      </p>
      {callMessage ? <p role="note" className="rounded-input border border-border bg-surface-2 p-2">{callMessage}</p> : null}
      {message ? <p role="alert">{message}</p> : null}
      {canControl ? (
        <div role="group" aria-label={s.timerControls} className="flex flex-wrap gap-2">
          {status === 'idle' ? <button type="button" className={btn} onClick={() => onControl('start')}>{s.timer.start}</button> : null}
          {status === 'running' ? <button type="button" className={btn} onClick={() => onControl('pause')}>{s.timer.pause}</button> : null}
          {status === 'paused' ? <button type="button" className={btn} onClick={() => onControl('resume')}>{s.timer.resume}</button> : null}
          {status !== 'finished' ? <button type="button" className={btn} onClick={() => onControl('next')}>{s.timer.next}</button> : null}
          {status !== 'finished' && status !== 'idle' ? <button type="button" className={btn} onClick={() => onControl('reset')}>{s.timer.reset}</button> : null}
        </div>
      ) : null}
    </section>
  );
}
