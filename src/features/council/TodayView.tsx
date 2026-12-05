// Views for the council's Today screen (what needs doing, oldest first) and the decisions list.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { reviewStrings } from '../review/strings';
import type { Decision, TodayData } from './today';
import { todayStrings as t } from './todayStrings';

function Card({ title, value, note, to, action }: { title: string; value: string; note?: string; to: string; action: string }) {
  return (
    <li className="rounded-card border border-border bg-surface p-4">
      <h2 className="text-base text-muted">{title}</h2>
      <p className="text-3xl font-bold">{value}</p>
      {note ? <p className="text-sm text-muted">{note}</p> : null}
      <Link to={to} className="mt-2 inline-block min-h-11 rounded-full border border-border px-4 py-2 font-semibold">
        {action}
      </Link>
    </li>
  );
}

export function ageText(hours: number): string {
  if (hours < 1) return t.underHour;
  if (hours < 48) return t.hours(hours);
  return t.days(Math.floor(hours / 24));
}

export function TodayView({
  data,
  onAway,
  error,
}: {
  data: TodayData;
  onAway: (until: string | null) => void | Promise<void>;
  error: boolean;
}) {
  const [date, setDate] = useState('');
  return (
    <div className="space-y-4">
      <h1>{t.title}</h1>
      {error ? <p role="alert">{t.awayFailed}</p> : null}
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Card
          title={t.cards.queue}
          value={String(data.queueCount)}
          note={data.queueCount > 0 ? t.oldest(ageText(data.oldestHours)) : t.nothingWaiting}
          to="/queue"
          action={t.open}
        />
        <Card title={t.cards.reports} value={String(data.reportsOpen)} to="/council/reports" action={t.open} />
        <Card title={t.cards.debates} value={String(data.debatesNeedRoster)} to="/debates" action={t.open} />
        <Card title={t.cards.codes} value={String(data.codesExpiring)} to="/council/codes" action={t.open} />
      </ul>
      <p>
        <Link to="/council/schedule" className="inline-flex min-h-11 items-center underline">
          {t.scheduleLink}
        </Link>
      </p>
      {data.overdueCount > 0 ? (
        <p role="note" className="rounded-input border border-border bg-surface-2 p-3">
          {t.overdue(data.overdueCount)}
        </p>
      ) : null}

      <section aria-label={t.cover} className="rounded-card border border-border bg-surface p-4">
        <h2>{t.cover}</h2>
        <p>{data.active.length > 0 ? t.activeNow(data.active.join(', ')) : t.noOneActive}</p>
        {data.away.length > 0 ? (
          <ul>
            {data.away.map((a) => (
              <li key={a.name}>{t.awayUntil(a.name, a.until)}</li>
            ))}
          </ul>
        ) : null}
        <form
          className="mt-3 flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void onAway(date || null);
          }}
        >
          <label className="block">
            <span className="block font-semibold">{t.awayLabel}</span>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="min-h-11 rounded-input border border-border bg-surface px-3"
            />
          </label>
          <button type="submit" className="min-h-11 rounded-full border border-border px-4 font-semibold">
            {date ? t.setAway : t.clearAway}
          </button>
        </form>
      </section>
    </div>
  );
}

export function DecisionsView({ items }: { items: Decision[] }) {
  return (
    <div className="space-y-4">
      <h1>{t.decisionsTitle}</h1>
      <p className="text-muted">{t.decisionsNote}</p>
      {items.length === 0 ? (
        <p>{t.noDecisions}</p>
      ) : (
        <ul className="space-y-2">
          {items.map((d) => (
            <li key={d.id} className="rounded-input border border-border bg-surface p-3">
              <span className="block text-sm text-muted">
                {reviewStrings.typeLabels[d.type]} · {reviewStrings.stateLabels[d.state as keyof typeof reviewStrings.stateLabels] ?? d.state}
              </span>
              <span className="font-semibold">{d.title}</span>
              <span className="block text-sm text-muted">{new Date(d.decidedAt).toLocaleDateString('en-IN')}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
