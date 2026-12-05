// View: the dossier library (/dossiers) with its filters.
import { Link } from 'react-router-dom';
import { LIBRARY_PAGE_SIZE, type LibraryFilters, type LibraryItem } from './library';
import { libraryStrings as s } from './libraryStrings';

export interface LibraryViewProps {
  items: LibraryItem[];
  total: number;
  filters: LibraryFilters;
  motions: { id: string; text: string }[];
  onChange: (next: LibraryFilters) => void;
  /** Students and mentors get a link to their own dossiers (T-182). */
  showMine?: boolean;
}

const field = 'min-h-11 w-full rounded-input border border-border bg-surface px-3';

/** The dossiers library: native selects and a checkbox, so every filter works from the keyboard. */
export function LibraryView({ items, total, filters, motions, onChange, showMine = false }: LibraryViewProps) {
  const pages = Math.max(1, Math.ceil(total / LIBRARY_PAGE_SIZE));
  const set = (patch: Partial<LibraryFilters>) => onChange({ ...filters, ...patch, page: 1 });
  const filtered = filters.motion || filters.level || filters.side || filters.verified;
  return (
    <div className="space-y-4">
      <h1>{s.title}</h1>
      {showMine ? (
        <p>
          <Link to="/dossiers/mine" className="inline-flex min-h-11 items-center font-semibold underline">
            {s.mine}
          </Link>
        </p>
      ) : null}
      <form aria-label={s.filtersLabel} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" onSubmit={(e) => e.preventDefault()}>
        <div>
          <label htmlFor="lib-motion" className="block font-semibold">
            {s.motion}
          </label>
          <select id="lib-motion" className={field} value={filters.motion ?? ''} onChange={(e) => set({ motion: e.target.value || null })}>
            <option value="">{s.anyMotion}</option>
            {motions.map((m) => (
              <option key={m.id} value={m.id}>
                {m.text}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="lib-level" className="block font-semibold">
            {s.level}
          </label>
          <select
            id="lib-level"
            className={field}
            value={filters.level ?? ''}
            onChange={(e) => set({ level: (e.target.value || null) as LibraryFilters['level'] })}
          >
            <option value="">{s.anyLevel}</option>
            <option value="junior">{s.junior}</option>
            <option value="senior">{s.senior}</option>
          </select>
        </div>
        <div>
          <label htmlFor="lib-side" className="block font-semibold">
            {s.side}
          </label>
          <select
            id="lib-side"
            className={field}
            value={filters.side ?? ''}
            onChange={(e) => set({ side: (e.target.value || null) as LibraryFilters['side'] })}
          >
            <option value="">{s.anySide}</option>
            <option value="proposition">{s.proposition}</option>
            <option value="opposition">{s.opposition}</option>
          </select>
        </div>
        <div className="flex items-end gap-2">
          <input id="lib-verified" type="checkbox" className="size-6" checked={filters.verified} onChange={(e) => set({ verified: e.target.checked })} />
          <label htmlFor="lib-verified" className="min-h-11 py-2">
            {s.verifiedOnly}
          </label>
        </div>
      </form>
      {filtered ? (
        <button
          type="button"
          onClick={() => onChange({ motion: null, level: null, side: null, verified: false, page: 1 })}
          className="min-h-11 font-semibold underline"
        >
          {s.clear}
        </button>
      ) : null}
      <p role="status" aria-live="polite" className="text-muted">
        {s.count(total)}
      </p>
      {items.length === 0 ? (
        <p>{s.empty}</p>
      ) : (
        <ul className="space-y-3">
          {items.map((d) => (
            <li key={d.id} className="space-y-1 rounded-input border border-border bg-surface p-4">
              <h2 className="text-lg font-bold">{d.motion}</h2>
              <p className="flex flex-wrap gap-2 text-muted">
                <span>{s[d.level]}</span>
                <span>{s[d.side]}</span>
                {d.verified ? <span className="font-semibold">Faculty Verified</span> : null}
              </p>
              <Link to={`/dossiers/${d.id}`} className="inline-flex min-h-11 items-center font-semibold underline">
                {s.read}
                <span className="sr-only">: {d.motion}</span>
              </Link>
            </li>
          ))}
        </ul>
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
