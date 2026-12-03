import { Link } from 'react-router-dom';
import { formatIst } from './ist';
import { DEBATE_FILTERS, DEBATE_PAGE_SIZE, type DebateFilter, type DebateRow, type MySignup, type RosterEntry } from './list';
import { listStrings as s } from './listStrings';
import { rosterStrings, seatLabel, type ApplyKind, type Side } from './roster';

export interface DebateListProps {
  items: DebateRow[];
  filter: DebateFilter;
  page: number;
  onFilter: (f: DebateFilter) => void;
  onPage: (p: number) => void;
}

export function DebateList({ items, filter, page, onFilter, onPage }: DebateListProps) {
  const total = items[0]?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / DEBATE_PAGE_SIZE));
  const chip = (on: boolean) =>
    `min-h-11 rounded-full border px-4 font-semibold ${on ? 'border-primary bg-primary text-on-solid' : 'border-border bg-surface'}`;
  return (
    <div className="space-y-4">
      <h1>{s.title}</h1>
      <div role="group" aria-label={s.filtersLabel} className="flex flex-wrap gap-2">
        {DEBATE_FILTERS.map((f) => (
          <button key={f} type="button" aria-pressed={filter === f} className={chip(filter === f)} onClick={() => onFilter(f)}>
            {s.filters[f]}
          </button>
        ))}
      </div>
      {items.length === 0 ? (
        <p>{s.empty[filter]}</p>
      ) : (
        <ul className="space-y-3">
          {items.map((d) => (
            <li key={d.id} className="space-y-2 rounded-input border border-border bg-surface p-4">
              <p className="text-muted">
                <span className="font-semibold">{s.status[d.status]}</span> · {formatIst(d.starts_at)}
              </p>
              <h2 className="text-lg font-bold">{d.motion_text}</h2>
              {d.status === 'scheduled' || d.status === 'open' ? (
                <p>{d.speaker_seats_left > 0 ? s.seatsLeft(d.speaker_seats_left) : s.full}</p>
              ) : null}
              <Link to={`/debates/${d.id}`} className="inline-flex min-h-11 items-center font-semibold underline">
                {s.details}
                <span className="sr-only">: {d.motion_text}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {pages > 1 ? (
        <nav aria-label={s.pageLabel} className="flex items-center gap-3">
          <button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)} className="min-h-11 rounded-full border border-border px-4 disabled:opacity-50">
            {s.previous}
          </button>
          <span>{s.pageOf(page, pages)}</span>
          <button type="button" disabled={page >= pages} onClick={() => onPage(page + 1)} className="min-h-11 rounded-full border border-border px-4 disabled:opacity-50">
            {s.next}
          </button>
        </nav>
      ) : null}
    </div>
  );
}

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
