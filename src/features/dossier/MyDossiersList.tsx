import { Link } from 'react-router-dom';
import { trackerKind, type MyDossier } from './submit';
import { submitStrings as s } from './submitStrings';

export interface MyDossiersListProps {
  items: MyDossier[];
  onNewVersion: (id: string) => void;
}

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
            <p>
              <span className="font-semibold">{s.status[kind]}</span>
              {kind === 'in_review' && d.position ? ` · ${s.queuePlace(d.position)}` : ''}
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
              <Link to={`/dossiers/${d.id}/edit`} className="inline-flex min-h-11 items-center font-semibold underline">
                {s.edit}
              </Link>
            ) : null}
            {kind === 'approved' ? (
              <div>
                <button
                  type="button"
                  onClick={() => onNewVersion(d.id)}
                  className="min-h-11 rounded-full border border-border px-4 font-semibold"
                >
                  {s.editApproved}
                </button>
                <p className="text-muted">{s.editApprovedNote}</p>
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
