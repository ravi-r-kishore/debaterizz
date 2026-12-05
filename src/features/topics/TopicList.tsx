import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Card, Chip, Spinner, inputLook } from '../../components/ui';
import { totalPages, type TopicSummary } from './topics';
import { topicStrings as s } from './strings';

export interface TopicListProps {
  /** While the first page loads, show a spinner, not the "no topics" empty state. */
  loading?: boolean;
  topics: TopicSummary[];
  total: number;
  page: number;
  category: string | null;
  search: string;
  categories: string[];
  onChange: (next: { category: string | null; search: string; page: number }) => void;
}

/** Topic list: category pills, search, 12 per page. All filtering happens on the server. */
export function TopicList({ loading = false, topics, total, page, category, search, categories, onChange }: TopicListProps) {
  const [draft, setDraft] = useState(search);
  const pages = totalPages(total);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1>{s.listTitle}</h1>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/topics/mine"
            className="inline-flex min-h-11 items-center whitespace-nowrap rounded-full border border-border px-4 font-semibold"
          >
            {s.myMotions}
          </Link>
          <Link
            to="/topics/propose"
            className="inline-flex min-h-11 items-center whitespace-nowrap rounded-full bg-brand px-5 font-semibold text-on-brand shadow-glow"
          >
            {s.propose}
          </Link>
        </div>
      </div>
      <form
        role="search"
        className="flex max-w-xl gap-2"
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
          className={inputLook}
        />
        <Button type="submit" variant="secondary">
          {s.searchButton}
        </Button>
      </form>
      <div role="group" aria-label={s.categoriesLabel} className="flex flex-wrap gap-2">
        {[null, ...categories].map((c) => (
          <Chip key={c ?? 'all'} pressed={c === category} onToggle={() => onChange({ category: c, search, page: 1 })}>
            {c ?? s.allCategories}
          </Chip>
        ))}
      </div>
      {loading ? (
        <Spinner label={s.loading} />
      ) : (
        <p className="text-muted" aria-live="polite">
          {s.resultsCount(total)}
        </p>
      )}
      {loading ? null : topics.length === 0 ? (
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
          <Button
            variant="secondary"
            disabled={page <= 1}
            onClick={() => onChange({ category, search, page: page - 1 })}
          >
            {s.previous}
          </Button>
          <span>{s.pageOf(page, pages)}</span>
          <Button
            variant="secondary"
            disabled={page >= pages}
            onClick={() => onChange({ category, search, page: page + 1 })}
          >
            {s.next}
          </Button>
        </nav>
      ) : null}
    </div>
  );
}
