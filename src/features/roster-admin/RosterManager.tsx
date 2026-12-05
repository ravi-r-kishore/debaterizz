// View: assign applicants to speaker, moderator and judge seats.
import { useState } from 'react';
import type { RosterEntry } from '../debates/list';
import type { RosterRole, Side } from '../debates/roster';
import { rosterStrings, seatLabel } from '../debates/roster';
import { rosterAdminStrings as s } from './strings';

export interface Applicant {
  user_id: string;
  display_name: string;
  kind: 'speaker' | 'watcher' | 'judge';
  preferred_side: Side | null;
  status: 'requested' | 'confirmed' | 'withdrawn';
}

export interface RosterManagerProps {
  applicants: Applicant[];
  roster: RosterEntry[];
  canAct: boolean;
  busy: boolean;
  message: string | null;
  onAssign: (userId: string, role: RosterRole, seat: { side: Side; position: number } | null) => void;
  onUnassign: (userId: string) => void;
}

const SEATS: { value: string; side: Side; position: number }[] = (['prop', 'opp'] as const).flatMap((side) =>
  [1, 2, 3].map((position) => ({ value: `${side}-${position}`, side, position })),
);

const btn = 'min-h-11 rounded-full border border-border bg-surface px-4 font-semibold disabled:opacity-50';

function ApplicantRow({ a, canAct, busy, onAssign }: { a: Applicant; canAct: boolean; busy: boolean; onAssign: RosterManagerProps['onAssign'] }) {
  const [seat, setSeat] = useState('');
  return (
    <li className="flex flex-wrap items-center gap-2">
      <span className="font-semibold">{a.display_name}</span>
      <span className="text-muted">
        {rosterStrings.kinds[a.kind]}
        {a.preferred_side ? ` · ${s.wish[a.preferred_side]}` : ''}
      </span>
      {canAct && a.kind === 'speaker' ? (
        <>
          <select aria-label={s.seatFor(a.display_name)} className="min-h-11 rounded border border-border bg-surface px-2" value={seat} onChange={(e) => setSeat(e.target.value)}>
            <option value="">{s.chooseSeat}</option>
            {SEATS.map((o) => (
              <option key={o.value} value={o.value}>{seatLabel(o.side, o.position)}</option>
            ))}
          </select>
          <button
            type="button"
            className={btn}
            disabled={busy}
            aria-label={s.assign(a.display_name)}
            onClick={() => {
              const chosen = SEATS.find((o) => o.value === seat);
              if (chosen) onAssign(a.user_id, 'speaker', { side: chosen.side, position: chosen.position });
            }}
          >
            {s.assignShort}
          </button>
        </>
      ) : null}
      {canAct && a.kind === 'judge' ? (
        <>
          <button type="button" className={btn} disabled={busy} aria-label={s.assignAs(a.display_name, 'judge')} onClick={() => onAssign(a.user_id, 'judge', null)}>
            {rosterStrings.roles.judge}
          </button>
          <button type="button" className={btn} disabled={busy} aria-label={s.assignAs(a.display_name, 'moderator')} onClick={() => onAssign(a.user_id, 'moderator', null)}>
            {rosterStrings.roles.moderator}
          </button>
        </>
      ) : null}
    </li>
  );
}

export function RosterManager({ applicants, roster, canAct, busy, message, onAssign, onUnassign }: RosterManagerProps) {
  const placed = new Set(roster.map((r) => r.user_id));
  const waiting = applicants.filter((a) => a.status !== 'withdrawn' && !placed.has(a.user_id));
  return (
    <section aria-labelledby="roster-admin-h" className="space-y-3">
      <h2 id="roster-admin-h">{s.title}</h2>
      {message ? <p role="status">{message}</p> : null}
      <h3 className="font-bold">{s.placed}</h3>
      {roster.length === 0 ? <p>{s.nobodyPlaced}</p> : null}
      <ul className="space-y-2">
        {roster.map((r) => (
          <li key={r.user_id} className="flex flex-wrap items-center gap-2">
            <span className="font-semibold">{r.display_name}</span>
            <span className="text-muted">
              {r.role === 'speaker' && r.side && r.position ? seatLabel(r.side, r.position) : rosterStrings.roles[r.role]}
            </span>
            {canAct ? (
              <button type="button" className={btn} disabled={busy} aria-label={s.remove(r.display_name)} onClick={() => onUnassign(r.user_id)}>
                {s.removeShort}
              </button>
            ) : null}
          </li>
        ))}
      </ul>
      <h3 className="font-bold">{s.waiting}</h3>
      {waiting.length === 0 ? <p>{s.nobodyWaiting}</p> : null}
      <ul className="space-y-2">
        {waiting.map((a) => (
          <ApplicantRow key={a.user_id} a={a} canAct={canAct} busy={busy} onAssign={onAssign} />
        ))}
      </ul>
    </section>
  );
}
