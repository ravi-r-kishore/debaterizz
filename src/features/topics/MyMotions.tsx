import { Link } from 'react-router-dom';
import { StatusChip } from '../../components/ui';
import type { Status } from '../../components/ui/StatusChip';
import type { MyMotion, MyMotionKind } from './topics';
import { topicStrings as s } from './strings';

const chip: Record<MyMotionKind, Status> = {
  draft: 'draft',
  in_review: 'pending',
  changes_requested: 'changes',
  approved: 'approved',
  rejected: 'rejected',
  hidden: 'hidden',
};

/** "My motions": every idea the student sent, with its status and the council's reason. */
export function MyMotions({ items }: { items: MyMotion[] }) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1>{s.mineTitle}</h1>
        <Link
          to="/topics/propose"
          className="inline-flex min-h-11 items-center whitespace-nowrap rounded-full bg-brand px-5 font-semibold text-on-brand shadow-glow"
        >
          {s.propose}
        </Link>
      </div>
      <p className="text-muted">{s.mineIntro}</p>
      {items.length === 0 ? (
        <p>{s.mineEmpty}</p>
      ) : (
        <ul className="space-y-3">
          {items.map((m) => (
            <li key={m.id} className="space-y-2 rounded-card border border-border bg-surface p-4">
              <h2 className="text-lg font-bold">{m.text}</h2>
              <p className="flex flex-wrap items-center gap-2">
                <StatusChip status={chip[m.kind]} label={s.mineStatus[m.kind]} />
                {m.category ? <span className="text-sm text-muted">{m.category}</span> : null}
              </p>
              {m.reason ? (
                <p>
                  {s.mineReason} {m.reason}
                </p>
              ) : null}
              {m.kind === 'approved' ? (
                <Link to={`/topics/${m.id}`} className="inline-flex min-h-11 items-center font-semibold underline">
                  {s.mineOpen}
                </Link>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
