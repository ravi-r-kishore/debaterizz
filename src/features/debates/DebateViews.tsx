// View: one debate's page (details, roster, sign-up). Re-exports DebateList for the list page.
import { Link } from 'react-router-dom';
import { formatIst } from './ist';
import type { DebateRow, MySignup, RosterEntry } from './list';
import { listStrings as s } from './listStrings';
import { rosterStrings, seatLabel, type ApplyKind, type Side } from './roster';

export { DebateList, type DebateListProps } from './DebateList';

function RosterTeam({ side, roster }: { side: Side; roster: RosterEntry[] }) {
  return (
    <section aria-label={s[side]} className="space-y-2">
      <h3 className="font-bold">{s[side]}</h3>
      <ol className="space-y-1">
        {[1, 2, 3].map((pos) => {
          const e = roster.find((r) => r.role === 'speaker' && r.side === side && r.position === pos);
          return (
            <li key={pos}>
              <span className="font-semibold">{seatLabel(side, pos)}:</span> {e ? e.display_name : <span className="text-muted">{s.seatOpen}</span>}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

export interface DebateDetailProps {
  debate: { id: string; motion_text: string; starts_at: string; status: DebateRow['status']; judges_needed: number };
  roster: RosterEntry[];
  mine: MySignup | null;
  viewerRole: string | null;
  busy?: boolean;
  message?: string | null;
  onApply: (kind: ApplyKind, side: Side | null) => void;
  onWithdraw: () => void;
}

export function DebateDetail({ debate, roster, mine, viewerRole, busy, message, onApply, onWithdraw }: DebateDetailProps) {
  const open = debate.status === 'scheduled' || debate.status === 'open';
  const names = (r: 'moderator' | 'judge') => roster.filter((e) => e.role === r).map((e) => e.display_name);
  const btn = 'min-h-11 rounded-full border border-border bg-surface px-4 font-semibold disabled:opacity-50';
  const active = mine && mine.status !== 'withdrawn';
  return (
    <div className="space-y-5">
      <Link to="/debates" className="inline-flex min-h-11 items-center underline">
        {s.back}
      </Link>
      <p className="text-muted">
        <span className="font-semibold">{s.status[debate.status]}</span> · {formatIst(debate.starts_at)}
      </p>
      <h1>{debate.motion_text}</h1>

      <section aria-labelledby="roster-h" className="space-y-3">
        <h2 id="roster-h">{s.roster}</h2>
        {roster.length === 0 ? <p>{s.rosterEmpty}</p> : null}
        <div className="grid gap-4 md:grid-cols-2">
          <RosterTeam side="prop" roster={roster} />
          <RosterTeam side="opp" roster={roster} />
        </div>
        {names('moderator').length > 0 ? (
          <p>
            <span className="font-semibold">{s.moderators}:</span> {names('moderator').join(', ')}
          </p>
        ) : null}
        <p>
          <span className="font-semibold">{s.judges}</span> ({debate.judges_needed}): {names('judge').join(', ') || s.seatOpen}
        </p>
      </section>

      {viewerRole === 'student' || viewerRole === 'mentor' ? (
        <section aria-labelledby="signup-h" className="space-y-3">
          <h2 id="signup-h">{s.signUpTitle}</h2>
          {!open ? <p>{s.signupClosed}</p> : null}
          {active ? (
            <p role="status">{s.yourSignup(rosterStrings.kinds[mine.kind], s.signupStatus[mine.status])}</p>
          ) : null}
          {message ? <p role="status">{message}</p> : null}
          {open ? (
            <div className="flex flex-wrap gap-2">
              {viewerRole === 'student' ? (
                <>
                  <button type="button" className={btn} disabled={busy} onClick={() => onApply('speaker', 'prop')}>{s.speakerProp}</button>
                  <button type="button" className={btn} disabled={busy} onClick={() => onApply('speaker', 'opp')}>{s.speakerOpp}</button>
                  <button type="button" className={btn} disabled={busy} onClick={() => onApply('speaker', null)}>{s.speakerAny}</button>
                  <button type="button" className={btn} disabled={busy} onClick={() => onApply('watcher', null)}>{s.watch}</button>
                </>
              ) : (
                <button type="button" className={btn} disabled={busy} onClick={() => onApply('judge', null)}>{s.judge}</button>
              )}
              {active ? (
                <button type="button" className={btn} disabled={busy} onClick={onWithdraw}>{s.withdraw}</button>
              ) : null}
            </div>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
