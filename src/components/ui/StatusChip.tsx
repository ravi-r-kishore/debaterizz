import { CircleCheck, CircleDot, CircleX, Clock, EyeOff, History, Hourglass, MessageSquareWarning, PencilLine } from 'lucide-react';
import { uiStrings as s } from './strings';

export type Status = keyof typeof s.status;

const kit = {
  live: { Icon: CircleDot, look: 'bg-brand text-on-brand', pulse: true },
  upcoming: { Icon: Clock, look: 'bg-surface-2 text-text border border-border', pulse: false },
  past: { Icon: History, look: 'bg-surface-2 text-muted border border-border', pulse: false },
  pending: { Icon: Hourglass, look: 'bg-warning text-on-amber', pulse: false },
  draft: { Icon: PencilLine, look: 'bg-surface-2 text-text border border-border', pulse: false },
  changes: { Icon: MessageSquareWarning, look: 'bg-transparent text-warning border border-warning', pulse: false },
  hidden: { Icon: EyeOff, look: 'bg-surface-2 text-muted border border-border', pulse: false },
  approved: { Icon: CircleCheck, look: 'bg-success text-on-solid', pulse: false },
  rejected: { Icon: CircleX, look: 'bg-danger text-on-solid', pulse: false },
} as const;

/** Colour is never the only cue: every status has a word and its own icon. */
export function StatusChip({ status, label }: { status: Status; label?: string }) {
  const { Icon, look, pulse } = kit[status];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-sm font-semibold ${look}`}
    >
      <Icon aria-hidden="true" size={16} className={pulse ? 'motion-safe:animate-pulse' : ''} />
      {label ?? s.status[status]}
    </span>
  );
}
