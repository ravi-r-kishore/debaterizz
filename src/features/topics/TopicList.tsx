import { useState } from 'react';
import { Link } from 'react-router-dom';
import { totalPages, type TopicSummary } from './topics';
import { topicStrings as s } from './strings';

export interface TopicListProps {
  topics: TopicSummary[];
  total: number;
  page: number;
  category: string | null;
  search: string;
  categories: string[];
  onChange: (next: { category: string | null; search: string; page: number }) => void;
}

/** Topic list: category pills, search, 12 per page. All filtering happens on the server. */
export function TopicList({ topics, total, page, category, search, categories, onChange }: TopicListProps) {
  const [draft, setDraft] = useState(search);
  const pages = totalPages(total);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1>{s.listTitle}</h1>
        <Link to="/topics/propose">{s.propose}</Link>
      </div>
      <form
        role="search"
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          onChange({ category, search: draft, page: 1 });
        }}
      >
        <label htmlFor="topic-search" className="sr-only">
          {s.searchLabel}
        </label>
        <input
          id="topic-search"
          type="search"
          value={draft}
          placeholder={s.searchLabel}
          onChange={(e) => setDraft(e.target.value)}
        />
        <button type="submit">{s.searchButton}</button>
      </form>
      <div role="group" aria-label={s.categoriesLabel} className="flex flex-wrap gap-2">
        {[null, ...categories].map((c) => (
          <button
            key={c ?? 'all'}
            type="button"
            aria-pressed={c === category}
            onClick={() => onChange({ category: c, search, page: 1 })}
            className="min-h-11 rounded-full border border-border px-4 aria-pressed:bg-brand aria-pressed:text-on-brand"
          >
            {c ?? s.allCategories}
          </button>
        ))}
      </div>
      <p className="text-muted" aria-live="polite">
        {s.resultsCount(total)}
      </p>
      {topics.length === 0 ? (
        <p className="rounded-panel border border-border bg-surface p-6 text-center">{s.empty}</p>
      ) : (
        <ul className="space-y-3">
          {topics.map((t) => (
            <li key={t.id} className="rounded-panel border border-border bg-surface p-4">
              <Link to={`/topics/${t.id}`} className="font-bold">
                {t.text}
              </Link>
              {t.category ? <p className="text-muted">{t.category}</p> : null}
            </li>
          ))}
        </ul>
      )}
      {pages > 1 ? (
        <nav aria-label={s.pageLabel} className="flex items-center gap-4">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => onChange({ category, search, page: page - 1 })}
          >
            {s.previous}
          </button>
          <span>{s.pageOf(page, pages)}</span>
          <button
            type="button"
            disabled={page >= pages}
            onClick={() => onChange({ category, search, page: page + 1 })}
          >
            {s.next}
          </button>
        </nav>
      ) : null}
    </div>
  );
}
