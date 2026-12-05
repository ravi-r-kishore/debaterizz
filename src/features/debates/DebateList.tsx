import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Card, Chip, StatusChip, inputLook } from '../../components/ui';
import { CoverBanner } from '../../components/art/CoverBanner';
import { formatIst } from './ist';
import { DEBATE_FILTERS, DEBATE_PAGE_SIZE, type DebateFilter, type DebateRow } from './list';
import { listStrings as s } from './listStrings';

export interface DebateListProps {
  items: DebateRow[];
  filter: DebateFilter;
  page: number;
  onFilter: (f: DebateFilter) => void;
  onPage: (p: number) => void;
  // Mentors only see debates they are rostered on, so an empty list says that.
  isMentor?: boolean;
}

function chipStatus(status: DebateRow['status']) {
  if (status === 'live') return 'live' as const;
  return status === 'finished' || status === 'cancelled' ? ('past' as const) : ('upcoming' as const);
}

function DebateCard({ d }: { d: DebateRow }) {
  const open = d.status === 'scheduled' || d.status === 'open';
  return (
    <li>
      <Card className="space-y-2 overflow-hidden transition-shadow duration-150 motion-safe:hover:shadow-md">
        <CoverBanner category={d.motion_text} />
        <div className="flex flex-wrap items-center gap-2">
          <StatusChip status={chipStatus(d.status)} />
          <span className="font-semibold">{s.status[d.status]}</span>
          <span className="text-muted">· {formatIst(d.starts_at)}</span>
        </div>
        <h2 className="text-lg font-bold">{d.motion_text}</h2>
        {open ? <p>{d.speaker_seats_left > 0 ? s.seatsLeft(d.speaker_seats_left) : s.full}</p> : null}
        <Link to={`/debates/${d.id}`} className="inline-flex min-h-11 items-center font-semibold underline">
          {s.details}
          <span className="sr-only">: {d.motion_text}</span>
        </Link>
      </Card>
    </li>
  );
}

export function DebateList({ items, filter, page, onFilter, onPage, isMentor = false }: DebateListProps) {
  const [query, setQuery] = useState('');
  const total = items[0]?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / DEBATE_PAGE_SIZE));
  const q = query.trim().toLowerCase();
  const shown = q ? items.filter((d) => d.motion_text.toLowerCase().includes(q)) : items;
  return (
    <div className="space-y-4">
      <h1>{s.title}</h1>
      <div role="group" aria-label={s.filtersLabel} className="flex flex-wrap gap-2">
        {DEBATE_FILTERS.map((f) => (
          <Chip key={f} pressed={filter === f} onToggle={() => onFilter(f)}>
            {s.filters[f]}
          </Chip>
        ))}
      </div>
      <div role="search" className="max-w-xl">
        <label htmlFor="debate-search" className="sr-only">
          {s.searchLabel}
        </label>
        <input
          id="debate-search"
          type="search"
          value={query}
          placeholder={s.searchLabel}
          onChange={(e) => setQuery(e.target.value)}
          className={inputLook}
        />
      </div>
      {shown.length === 0 ? (
        <Card className="space-y-2 text-center">
          <p>{items.length === 0 ? (isMentor && filter === 'upcoming' ? s.mentorEmpty : s.empty[filter]) : s.noMatch}</p>
          <Link to="/topics" className="inline-flex min-h-11 items-center font-semibold underline">
            {s.exploreTopics}
          </Link>
        </Card>
      ) : (
        <ul className="space-y-3">
          {shown.map((d) => (
            <DebateCard key={d.id} d={d} />
          ))}
        </ul>
      )}
      {pages > 1 ? (
        <nav aria-label={s.pageLabel} className="flex items-center gap-3">
          <button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)} className="min-h-11 rounded-full border border-border px-4 font-semibold disabled:cursor-not-allowed disabled:opacity-40">
            {s.previous}
          </button>
          <span>{s.pageOf(page, pages)}</span>
          <button type="button" disabled={page >= pages} onClick={() => onPage(page + 1)} className="min-h-11 rounded-full border border-border px-4 font-semibold disabled:cursor-not-allowed disabled:opacity-40">
            {s.next}
          </button>
        </nav>
      ) : null}
    </div>
  );
}
