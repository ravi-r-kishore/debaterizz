import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown } from 'lucide-react';
import { Button } from '../../components/ui';
import { CoverBanner } from '../../components/art/CoverBanner';
import { ReportButton } from '../reports/ReportButton';
import { safeSourceUrl, type TopicDetail, type TopicPoint } from './topics';
import { topicStrings as s } from './strings';

function PointItem({ p, open, onToggle }: { p: TopicPoint; open: boolean; onToggle: () => void }) {
  const url = safeSourceUrl(p.sourceUrl);
  const label = p.sourceLabel || s.sourceFallback;
  return (
    <li className="rounded-panel border border-border bg-surface p-3">
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="flex min-h-11 w-full items-center justify-between gap-3 text-left font-semibold"
      >
        <span>{p.point}</span>
        <ChevronDown
          aria-hidden="true"
          size={20}
          className={`shrink-0 text-brand transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open ? (
        <div className="mt-2 space-y-2">
          {p.counterpoint ? (
            <p>
              <strong>{s.counterpoint}: </strong>
              {p.counterpoint}
            </p>
          ) : null}
          {p.sourceLabel || url ? (
            <p>
              {url ? (
                <a
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className="inline-flex min-h-11 items-center rounded-full border border-border bg-surface-2 px-3 text-sm"
                >
                  {s.source(label)}
                </a>
              ) : (
                <span className="inline-flex rounded-full border border-border bg-surface-2 px-3 py-1 text-sm text-muted">
                  {s.source(label)}
                </span>
              )}
            </p>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

/** Topic page (PRD 12.6): breadcrumb, context, open all, For and Against. Tabs on phones, columns from md up. */
export function TopicDetailView({ topic, children }: { topic: TopicDetail; children?: ReactNode }) {
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [tab, setTab] = useState<'prop' | 'opp'>('prop');
  const allOpen = topic.points.length > 0 && open.size === topic.points.length;
  const toggle = (id: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const column = (side: 'prop' | 'opp', title: string) => {
    const pts = topic.points.filter((p) => p.side === side);
    return (
      <section
        id={`panel-${side}`}
        role="tabpanel"
        aria-labelledby={`tab-${side}`}
        aria-label={title}
        className={`${tab === side ? 'block' : 'hidden'} space-y-3 md:block`}
      >
        <h2 className="hidden md:block">{title}</h2>
        {pts.length === 0 ? (
          <p className="text-muted">{s.noPoints}</p>
        ) : (
          <ul className="space-y-3">
            {pts.map((p) => (
              <PointItem key={p.id} p={p} open={open.has(p.id)} onToggle={() => toggle(p.id)} />
            ))}
          </ul>
        )}
      </section>
    );
  };

  return (
    <div className="space-y-6">
      <nav aria-label={s.breadcrumbLabel}>
        <ol className="flex gap-2 text-muted">
          <li>
            <Link to="/topics">{s.breadcrumbTopics}</Link>
          </li>
          {topic.category ? <li aria-hidden="true">/ {topic.category}</li> : null}
        </ol>
      </nav>
      <CoverBanner category={topic.category ?? topic.text} />
      <h1>{topic.text}</h1>
      {children}
      <div>
        <ReportButton type="motion" id={topic.id} label="Report this motion" />
      </div>
      <section aria-labelledby="topic-context" className="space-y-2">
        <h2 id="topic-context">{s.context}</h2>
        {topic.context ? (
          topic.context.split(/\n{2,}/).map((para, i) => <p key={i}>{para}</p>)
        ) : (
          <p className="text-muted">{s.noContext}</p>
        )}
      </section>
      <div>
        <Button
          variant="secondary"
          disabled={topic.points.length === 0}
          onClick={() => setOpen(allOpen ? new Set() : new Set(topic.points.map((p) => p.id)))}
        >
          {allOpen ? s.closeAll : s.openAll}
        </Button>
      </div>
      <div role="tablist" aria-label={s.sideTabs} className="flex gap-2 md:hidden">
        {(
          [
            ['prop', s.pointsFor],
            ['opp', s.pointsAgainst],
          ] as const
        ).map(([side, label]) => (
          <button
            key={side}
            id={`tab-${side}`}
            role="tab"
            type="button"
            aria-selected={tab === side}
            aria-controls={`panel-${side}`}
            onClick={() => setTab(side)}
            className="min-h-11 flex-1 rounded-full border border-border aria-selected:bg-brand aria-selected:text-on-brand"
          >
            {label}
          </button>
        ))}
      </div>
      <div className="grid gap-6 md:grid-cols-2">
        {column('prop', s.pointsFor)}
        {column('opp', s.pointsAgainst)}
      </div>
    </div>
  );
}
