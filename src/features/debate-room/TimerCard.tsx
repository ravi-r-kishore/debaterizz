// View: the shared speech timer and the moderator's controls. Timing rules are in src/lib/wsdc/timer.ts.
import { useEffect, useRef, useState } from 'react';
import { Button, SideBadge } from '../../components/ui';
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
  const showOver = view.overrunMs > 0;
  return (
    <section aria-labelledby="timer-h" className="space-y-3 rounded-card border border-border bg-surface p-4">
      <h2 id="timer-h" className="text-lg">{s.timerTitle}</h2>
      {speech ? (
        <p className="flex flex-wrap items-center gap-2 font-bold">
          <SideBadge side={speech.side} />
          {s.speechName(speech.side, speech.kind, speech.position)}
          <span className="font-normal text-muted"> · {s.speechOf(index + 1, total)}</span>
        </p>
      ) : null}
      <p aria-hidden="true" className="tabular text-5xl font-bold lg:text-7xl">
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
          {status === 'idle' ? <Button onClick={() => onControl('start')}>{s.timer.start}</Button> : null}
          {status === 'running' ? <Button variant="secondary" onClick={() => onControl('pause')}>{s.timer.pause}</Button> : null}
          {status === 'paused' ? <Button onClick={() => onControl('resume')}>{s.timer.resume}</Button> : null}
          {status !== 'finished' ? <Button variant="secondary" onClick={() => onControl('next')}>{s.timer.next}</Button> : null}
          {status !== 'finished' && status !== 'idle' ? <Button variant="secondary" onClick={() => onControl('reset')}>{s.timer.reset}</Button> : null}
        </div>
      ) : null}
    </section>
  );
}
