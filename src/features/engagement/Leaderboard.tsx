// View: the leaderboard on /leaderboard. Only children whose parent turned it on appear.
import { Chip } from '../../components/ui';
import type { BoardRow, Scope } from './api';
import { engagementStrings as s } from './strings';

export interface LeaderboardProps {
  scope: Scope;
  onScope: (scope: Scope) => void;
  rows: BoardRow[];
}

/** Display names, XP and badge counts only. No photos, no real names. */
export function Leaderboard({ scope, onScope, rows }: LeaderboardProps) {
  const label = scope === 'global' ? s.board.global : s.board.week;
  return (
    <div className="space-y-6">
      <h1>{s.board.title}</h1>
      <p className="text-muted">{s.board.intro}</p>
      <div className="flex flex-wrap gap-2">
        <Chip pressed={scope === 'global'} onToggle={() => onScope('global')}>
          {s.board.global}
        </Chip>
        <Chip pressed={scope === 'week'} onToggle={() => onScope('week')}>
          {s.board.week}
        </Chip>
      </div>
      {rows.length === 0 ? (
        <p className="text-muted">{s.board.empty}</p>
      ) : (
        <table className="w-full text-left">
          <caption className="sr-only">{s.board.caption(label)}</caption>
          <thead>
            <tr>
              <th scope="col">{s.board.name}</th>
              <th scope="col">{s.board.xp}</th>
              <th scope="col">{s.board.badges}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={`${r.name}-${i}`} className="border-t border-border">
                <th scope="row" className="py-2 font-semibold">
                  {r.name}
                </th>
                <td>{r.xp}</td>
                <td>{r.badges}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
