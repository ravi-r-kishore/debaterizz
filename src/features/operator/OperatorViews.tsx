// Views for the Operator's Today screen, the key rotation checklist and the break-glass access log.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { operatorStrings as t } from './strings';
import {
  ageLabel,
  healthGauges,
  type AccessEntry,
  type AccessInput,
  type GaugeLevel,
  type KeyRow,
  type OperatorToday,
} from './today';

function Card({ title, value, note, to }: { title: string; value: string; note?: string; to: string }) {
  return (
    <li className="rounded-card border border-border bg-surface p-4">
      <h2 className="text-base text-muted">{title}</h2>
      <p className="text-3xl font-bold">{value}</p>
      {note ? <p className="text-sm text-muted">{note}</p> : null}
      <Link to={to} className="mt-2 inline-block min-h-11 rounded-full border border-border px-4 py-2 font-semibold">
        {t.open}
      </Link>
    </li>
  );
}

function waiting(count: number, oldestHours: number): string {
  return count > 0 ? t.oldest(ageLabel(oldestHours)) : t.nothingWaiting;
}

// Colour is never the only signal: every level also has words.
const levelClass: Record<GaugeLevel, string> = {
  ok: 'border-success',
  amber: 'border-warning',
  red: 'border-danger',
  unknown: 'border-border',
};

export function OperatorTodayView({
  data,
  now,
  onAway,
  error,
}: {
  data: OperatorToday;
  now: Date;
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
          title={t.cards.families}
          value={String(data.pendingFamilies)}
          note={waiting(data.pendingFamilies, data.pendingOldestHours)}
          to="/operator/accounts"
        />
        <Card
          title={t.cards.escalations}
          value={String(data.escalations)}
          note={waiting(data.escalations, data.escalationsOldestHours)}
          to="/operator/concerns"
        />
        <Card
          title={t.cards.hidden}
          value={String(data.hidden)}
          note={waiting(data.hidden, data.hiddenOldestHours)}
          to="/operator/hidden"
        />
        {data.dataRequests === null ? (
          <Card title={t.cards.dataRequests} value="–" note={t.notTracked} to="/operator/requests" />
        ) : (
          <Card
            title={t.cards.dataRequests}
            value={String(data.dataRequests)}
            note={data.dataRequests > 0 && data.dataRequestsDueDays !== null ? t.dueIn(data.dataRequestsDueDays) : t.nothingWaiting}
            to="/operator/requests"
          />
        )}
        <Card title={t.cards.mentors} value={String(data.mentorApplications)} to="/operator/mentors" />
        <Card title={t.cards.reports} value={String(data.reportsOver48h)} to="/operator/reports" />
        <Card
          title={t.cards.cover}
          value={String(data.councilActive)}
          note={t.cover(data.councilActive, data.councilTotal)}
          to="/operator/council"
        />
      </ul>
      <p>
        <Link to="/operator/settings" className="inline-block min-h-11 rounded-full border border-border px-4 py-2 font-semibold">
          {t.settingsLink}
        </Link>{' '}
        <Link to="/operator/legal" className="inline-block min-h-11 rounded-full border border-border px-4 py-2 font-semibold">
          {t.legalLink}
        </Link>{' '}
        <Link to="/operator/seats" className="inline-block min-h-11 rounded-full border border-border px-4 py-2 font-semibold">
          {t.seatsLink}
        </Link>
      </p>

      <section aria-label={t.healthTitle} className="space-y-2">
        <h2>{t.healthTitle}</h2>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {healthGauges(data.health, now).map((g) => (
            <li key={g.id} className={`rounded-card border-2 bg-surface p-3 ${levelClass[g.level]}`}>
              <span className="block text-sm text-muted">{g.label}</span>
              <span className="block font-semibold">{g.valueText}</span>
              <span className="block text-sm">{g.level === 'unknown' ? '' : t.level[g.level]}</span>
            </li>
          ))}
        </ul>
      </section>

      <section aria-label={t.awayTitle} className="rounded-card border border-border bg-surface p-4">
        <h2>{t.awayTitle}</h2>
        {data.away.me ? <p>{t.awayMe(data.away.me)}</p> : null}
        {data.away.other ? <p role="note">{t.awayOther(data.away.other)}</p> : null}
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

export function KeysView({
  keys,
  onMark,
  today,
  error,
}: {
  keys: KeyRow[];
  onMark: (service: string, on: string) => void | Promise<void>;
  today: string;
  error: boolean;
}) {
  return (
    <div className="space-y-4">
      <h1>{t.keysTitle}</h1>
      <p className="text-muted">{t.keysNote}</p>
      {error ? <p role="alert">{t.keysFailed}</p> : null}
      <ul className="space-y-3">
        {keys.map((k) => (
          <li key={k.service} className="rounded-card border border-border bg-surface p-4">
            <h2 className="text-base">{k.label}</h2>
            <p>{k.howTo}</p>
            <p className="text-sm text-muted">{k.lastRotated ? t.lastRotated(k.lastRotated) : t.neverRotated}</p>
            <button
              type="button"
              onClick={() => void onMark(k.service, today)}
              className="mt-2 min-h-11 rounded-full border border-border px-4 font-semibold"
            >
              {t.rotatedToday}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function AccessLogView({
  entries,
  onSave,
  error,
  today,
}: {
  entries: AccessEntry[];
  onSave: (i: AccessInput) => void | Promise<void>;
  error: boolean;
  today: string;
}) {
  const [usedOn, setUsedOn] = useState(today);
  const [service, setService] = useState('');
  const [reason, setReason] = useState('');
  const [changed, setChanged] = useState('');
  const [short, setShort] = useState(false);
  const field = 'min-h-11 w-full rounded-input border border-border bg-surface px-3';
  return (
    <div className="space-y-4">
      <h1>{t.accessTitle}</h1>
      <p className="text-muted">{t.accessNote}</p>
      {error ? <p role="alert">{t.accessFailed}</p> : null}
      <form
        className="space-y-3 rounded-card border border-border bg-surface p-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!service.trim() || reason.trim().length < 10) {
            setShort(true);
            return;
          }
          setShort(false);
          void onSave({ usedOn, service: service.trim(), reason: reason.trim(), changed: changed.trim() });
        }}
      >
        <label className="block">
          <span className="block font-semibold">{t.accessDate}</span>
          <input type="date" value={usedOn} max={today} onChange={(e) => setUsedOn(e.target.value)} className={field} />
        </label>
        <label className="block">
          <span className="block font-semibold">{t.accessService}</span>
          <input value={service} maxLength={80} onChange={(e) => setService(e.target.value)} className={field} />
        </label>
        <label className="block">
          <span className="block font-semibold">{t.accessWhy}</span>
          <textarea value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} className={field} />
        </label>
        <label className="block">
          <span className="block font-semibold">{t.accessChanged}</span>
          <textarea value={changed} maxLength={500} onChange={(e) => setChanged(e.target.value)} className={field} />
        </label>
        {short ? <p role="alert">{t.accessTooShort}</p> : null}
        <button type="submit" className="min-h-11 rounded-full bg-brand px-6 font-semibold text-on-brand">
          {t.accessRecord}
        </button>
      </form>
      {entries.length === 0 ? (
        <p>{t.accessEmpty}</p>
      ) : (
        <ul className="space-y-2">
          {entries.map((e) => (
            <li key={e.id} className="rounded-input border border-border bg-surface p-3">
              <span className="block text-sm text-muted">
                {e.usedOn} · {e.service}
              </span>
              <span className="block font-semibold">{e.reason}</span>
              {e.changed ? <span className="block text-sm">{e.changed}</span> : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
