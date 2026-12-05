// View: the resource library with filters and sorting.
import { Link } from 'react-router-dom';
import { Card, Chip } from '../../components/ui';
import { ReportButton } from '../reports/ReportButton';
import {
  FORMATS,
  LEVELS,
  RESOURCE_PAGE_SIZE,
  type ResourceFilters,
  type ResourceRow,
  type Sort,
} from './resources';
import { resourceStrings as s } from './strings';

export interface ResourceLibraryProps {
  items: ResourceRow[];
  total: number;
  filters: ResourceFilters;
  topics: string[];
  onChange: (next: ResourceFilters) => void;
}

function Chips<T extends string>({
  label,
  options,
  value,
  text,
  onPick,
}: {
  label: string;
  options: readonly T[];
  value: T | null;
  text: (o: T) => string;
  onPick: (o: T | null) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-2">
      <span className="font-semibold">{label}</span>
      <Chip pressed={value === null} onToggle={() => onPick(null)}>
        {s.all}
      </Chip>
      {options.map((o) => (
        <Chip key={o} pressed={value === o} onToggle={() => onPick(o)}>
          {text(o)}
        </Chip>
      ))}
    </div>
  );
}

function ExternalLink({ url, title }: { url: string; title: string }) {
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-semibold underline">
      {s.open}
      <span className="sr-only">
        : {title} ({s.opensNewTab})
      </span>
    </a>
  );
}

/** Chip filters over a sortable table; cards on phones. All native controls, so it is keyboard friendly. */
export function ResourceLibrary({ items, total, filters, topics, onChange }: ResourceLibraryProps) {
  const pages = Math.max(1, Math.ceil(total / RESOURCE_PAGE_SIZE));
  const set = (patch: Partial<ResourceFilters>) => onChange({ ...filters, ...patch, page: 1 });
  const sortBy = (col: Sort) =>
    set({ sort: col, dir: filters.sort === col && filters.dir === 'asc' ? 'desc' : 'asc' });
  const ariaSort = (col: Sort) =>
    filters.sort === col ? (filters.dir === 'asc' ? 'ascending' : 'descending') : 'none';
  const cols: { key: Exclude<Sort, 'newest'>; text: string }[] = [
    { key: 'title', text: s.columns.title },
    { key: 'format', text: s.columns.format },
    { key: 'level', text: s.columns.level },
    { key: 'topic', text: s.columns.topic },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1>{s.title}</h1>
        <Link to="/resources/share" className="inline-flex min-h-11 items-center font-semibold underline">
          {s.share}
        </Link>
      </div>
      <p className="text-muted">{s.intro}</p>
      <div role="group" aria-label={s.filtersLabel} className="space-y-3">
        <Chips label={s.formatGroup} options={FORMATS} value={filters.format} text={(o) => s.formats[o]} onPick={(format) => set({ format })} />
        <Chips label={s.levelGroup} options={LEVELS} value={filters.level} text={(o) => s.levels[o]} onPick={(level) => set({ level })} />
        {topics.length > 0 ? (
          <Chips label={s.topicGroup} options={topics} value={filters.topic} text={(o) => o} onPick={(topic) => set({ topic })} />
        ) : null}
      </div>
      <p role="status" aria-live="polite" className="text-muted">
        {s.count(total)}
      </p>

      {items.length === 0 ? (
        <Card className="space-y-2 text-center">
          <p>{s.empty}</p>
          <Link to="/resources/share" className="inline-flex min-h-11 items-center font-semibold underline">
            {s.share}
          </Link>
        </Card>
      ) : (
        <>
          <table aria-label={s.tableLabel} className="hidden w-full text-left md:table">
            <thead>
              <tr>
                {cols.map((c) => (
                  <th key={c.key} scope="col" aria-sort={ariaSort(c.key)} className="border-b border-border p-2">
                    <button
                      type="button"
                      onClick={() => sortBy(c.key)}
                      aria-label={s.sortBy(c.text, filters.sort === c.key && filters.dir === 'asc' ? 'desc' : 'asc')}
                      className="min-h-11 font-bold"
                    >
                      {c.text}
                      <span aria-hidden="true">{filters.sort === c.key ? (filters.dir === 'asc' ? ' ▲' : ' ▼') : ''}</span>
                    </button>
                  </th>
                ))}
                <th scope="col" className="border-b border-border p-2">
                  <span className="sr-only">{s.open}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((r) => (
                <tr key={r.id} className="border-b border-border align-top">
                  <th scope="row" className="p-2 font-semibold">
                    {r.title}
                    {r.description ? <span className="block font-normal text-muted">{r.description}</span> : null}
                  </th>
                  <td className="p-2">{s.formats[r.format]}</td>
                  <td className="p-2">{r.level ? s.levels[r.level] : ''}</td>
                  <td className="p-2">{r.topic ?? ''}</td>
                  <td className="p-2">
                    <ExternalLink url={r.url} title={r.title} />
                    <ReportButton type="resource" id={r.id} label={`Report ${r.title}`} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <ul className="space-y-3 md:hidden">
            {items.map((r) => (
              <li key={r.id}>
                <Card className="space-y-1">
                  <h2 className="text-lg font-bold">{r.title}</h2>
                  <p className="text-muted">
                    {[s.formats[r.format], r.level ? s.levels[r.level] : null, r.topic].filter(Boolean).join(' · ')}
                  </p>
                  {r.description ? <p>{r.description}</p> : null}
                  <ExternalLink url={r.url} title={r.title} />
                  <div>
                    <ReportButton type="resource" id={r.id} label={`Report ${r.title}`} />
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        </>
      )}

      {pages > 1 ? (
        <nav aria-label={s.pageLabel} className="flex items-center gap-3">
          <button
            type="button"
            disabled={filters.page <= 1}
            onClick={() => onChange({ ...filters, page: filters.page - 1 })}
            className="min-h-11 rounded-full border border-border px-4 disabled:opacity-50"
          >
            {s.previous}
          </button>
          <span>{s.pageOf(filters.page, pages)}</span>
          <button
            type="button"
            disabled={filters.page >= pages}
            onClick={() => onChange({ ...filters, page: filters.page + 1 })}
            className="min-h-11 rounded-full border border-border px-4 disabled:opacity-50"
          >
            {s.next}
          </button>
        </nav>
      ) : null}
    </div>
  );
}
