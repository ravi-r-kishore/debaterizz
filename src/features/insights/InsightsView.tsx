// View and page: /insights. Aggregate totals only (PRD 13.1).
import { useQuery } from '@tanstack/react-query';
import { ErrorState } from '../shell/States';
import { groupInsights, loadInsights, metricLabel, valueText, type InsightRow } from './insights';
import { insightsStrings as t } from './strings';

const bandLabel = (r: InsightRow) => (r.band === 'junior' ? ` · ${t.junior}` : r.band === 'senior' ? ` · ${t.senior}` : '');

export function InsightsView({ rows }: { rows: InsightRow[] }) {
  const groups = groupInsights(rows);
  return (
    <section>
      <h1 className="text-2xl font-bold">{t.title}</h1>
      <p className="text-muted">{t.intro}</p>
      {rows.length === 0 ? <p className="mt-4">{t.noData}</p> : <p className="mt-2 text-sm text-muted">{t.updated(rows[0].date)}</p>}
      {groups.map((g) => (
        <section key={g.id} aria-labelledby={`insights-${g.id}`} className="mt-6">
          <h2 id={`insights-${g.id}`} className="text-lg font-semibold">
            {g.title}
          </h2>
          <ul className="mt-2 grid gap-3 sm:grid-cols-2">
            {g.rows.map((r) => (
              <li key={`${r.metric}-${r.band ?? 'all'}`} className="rounded-card border border-border bg-surface p-4">
                <p className="text-base text-muted">
                  {metricLabel(r.metric)}
                  {bandLabel(r)}
                </p>
                <p className="text-2xl font-bold">{valueText(r)}</p>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </section>
  );
}

export function InsightsPage() {
  const q = useQuery({ queryKey: ['insights'], queryFn: loadInsights, retry: false });
  if (q.isError) return <ErrorState onRetry={() => void q.refetch()} />;
  if (!q.data) return null;
  return <InsightsView rows={q.data} />;
}
