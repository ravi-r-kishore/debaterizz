import { Link } from 'react-router-dom';
import { Button, StatusChip } from '../../components/ui';
import type { Status } from '../../components/ui/StatusChip';
import { trackerKind, type MyDossier } from './submit';
import { submitStrings as s } from './submitStrings';

export interface MyDossiersListProps {
  items: MyDossier[];
  onNewVersion: (id: string) => void;
}

const chip: Record<ReturnType<typeof trackerKind>, Status> = {
  draft: 'draft',
  in_review: 'pending',
  changes_requested: 'changes',
  approved: 'approved',
  rejected: 'rejected',
  replaced: 'hidden',
};

/** "My dossiers": one card per dossier with a plain-words status tracker. */
export function MyDossiersList({ items, onNewVersion }: MyDossiersListProps) {
  if (items.length === 0) {
    return (
      <div className="space-y-3">
        <p>{s.empty}</p>
        <Link to="/topics" className="inline-flex min-h-11 items-center font-semibold underline">
          {s.pickTopic}
        </Link>
      </div>
    );
  }
  return (
    <ul className="space-y-3">
      {items.map((d) => {
        const kind = trackerKind(d.status, d.latest);
        return (
          <li key={d.id} className="space-y-2 rounded-input border border-border bg-surface p-4">
            <h2 className="text-lg font-bold">{d.motion || '(untitled)'}</h2>
            <p className="flex flex-wrap items-center gap-2">
              <StatusChip status={chip[kind]} label={s.status[kind]} />
              {d.verified ? <StatusChip status="approved" label={s.facultyVerified} /> : null}
              {kind === 'in_review' && d.position ? <span className="text-muted">{s.queuePlace(d.position)}</span> : null}
            </p>
            {d.replaces_id && kind !== 'approved' ? <p className="text-muted">{s.versionNote}</p> : null}
            {kind === 'changes_requested' && d.latest?.reason ? (
              <p>
                {s.reasonPrefix} {d.latest.reason}
              </p>
            ) : null}
            {kind === 'rejected' && d.latest?.reason ? (
              <p>
                {s.reasonPrefix} {d.latest.reason}
              </p>
            ) : null}
            {kind === 'draft' || kind === 'changes_requested' ? (
              <Link
                to={`/dossiers/${d.id}/edit`}
                className="inline-flex min-h-11 items-center rounded-full border border-border px-4 font-semibold"
              >
                {s.edit}
              </Link>
            ) : null}
            {kind === 'approved' ? (
              <div>
                <Button variant="secondary" onClick={() => onNewVersion(d.id)}>
                  {s.editApproved}
                </Button>
                <p className="text-muted">{s.editApprovedNote}</p>
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
