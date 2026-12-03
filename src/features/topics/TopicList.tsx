import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Card, Chip } from '../../components/ui';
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
          <Chip key={c ?? 'all'} pressed={c === category} onToggle={() => onChange({ category: c, search, page: 1 })}>
            {c ?? s.allCategories}
          </Chip>
        ))}
      </div>
      <p className="text-muted" aria-live="polite">
        {s.resultsCount(total)}
      </p>
      {topics.length === 0 ? (
        <Card className="space-y-2 text-center">
          <p>{s.empty}</p>
          <Link to="/topics/propose" className="inline-flex min-h-11 items-center font-semibold underline">
            {s.propose}
          </Link>
        </Card>
      ) : (
        <ul className="space-y-3">
          {topics.map((t) => (
            <li key={t.id}>
              <Card className="space-y-1 transition-shadow duration-150 motion-safe:hover:shadow-md">
                <Link to={`/topics/${t.id}`} className="font-bold">
                  {t.text}
                </Link>
                {t.category ? (
                  <p>
                    <span className="inline-flex rounded-full border border-border bg-surface-2 px-3 py-1 text-sm text-muted">
                      {t.category}
                    </span>
                  </p>
                ) : null}
              </Card>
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
