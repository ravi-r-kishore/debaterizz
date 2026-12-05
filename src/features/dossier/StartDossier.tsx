import { submitStrings as s } from './submitStrings';

interface Motion {
  id: string;
  text: string;
}

/** Approved motions the person has no dossier for yet (any status counts as "has one"). */
export function motionsWithoutDossier<M extends Motion>(motions: M[], mine: { motion_id: string }[]): M[] {
  const taken = new Set(mine.map((d) => d.motion_id));
  return motions.filter((m) => !taken.has(m.id));
}

/** "Start a new dossier": a list of approved motions to pick from. */
export function StartDossier(props: {
  motions: Motion[];
  mine: { motion_id: string }[];
  onStart: (motionId: string) => void;
  busy?: boolean;
}) {
  const open = motionsWithoutDossier(props.motions, props.mine);
  return (
    <section aria-labelledby="start-dossier" className="space-y-3">
      <h2 id="start-dossier">{s.startTitle}</h2>
      {open.length === 0 ? (
        <p>{s.startNone}</p>
      ) : (
        <ul className="space-y-2">
          {open.map((m) => (
            <li key={m.id}>
              <button
                type="button"
                disabled={props.busy}
                onClick={() => props.onStart(m.id)}
                className="min-h-11 w-full rounded-input border border-border bg-surface px-4 text-left font-semibold"
              >
                {m.text}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
