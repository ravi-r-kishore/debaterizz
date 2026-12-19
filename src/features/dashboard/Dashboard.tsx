import { Link } from 'react-router-dom';
import { ChevronRight, Flame, Star } from 'lucide-react';
import { Card, InfoTip, RolePill } from '../../components/ui';
import { Art } from '../../components/art/Art';
import type { BadgeRow } from '../engagement/api';
import { BadgeList } from '../engagement/BadgeList';
import { engagementStrings as es } from '../engagement/strings';
import { EngagementLinks } from '../engagement/EngagementLinks';
import { FreezeCard } from '../engagement/FreezeCard';
import { formatIst } from '../debates/ist';
import { dashboardStrings as s } from './strings';

export interface NextDebate {
  id: string;
  startsAt: string;
  motion: string | null;
}

export interface DashboardProps {
  nextDebate: NextDebate | null;
  xp: number;
  streakWeeks: number;
  // Parents get one extra link, to their children's page.
  isParent?: boolean;
  // Parents: names of children still waiting for consent (live check 2026-12-05).
  waitingForConsent?: string[];
  // When given, students see the one-tap exam-week pause.
  onFreeze?: () => Promise<boolean>;
  // The same list the badges page shows (T-183).
  badges?: BadgeRow[];
}

/** Student dashboard (PRD 12): next debate, then XP and streak, then things to do. No unread-count badges. */
export function Dashboard({
  nextDebate,
  xp,
  streakWeeks,
  isParent = false,
  waitingForConsent = [],
  onFreeze,
  badges = [],
}: DashboardProps) {
  return (
    <div className="space-y-6">
      {isParent ? null : (
        // Phones: a taller 2:1 strip anchored on the trophy group, so it is not a tiny thumbnail (crop QA 2026-12-19).
        <Art
          name="dashboard-header"
          className="aspect-[2/1] w-full rounded-panel object-cover object-[85%_center] sm:aspect-[3/1] sm:object-right"
        />
      )}
      <div className="flex flex-wrap items-center gap-3">
        <h1>{s.title}</h1>
        {isParent ? null : <RolePill>{s.role}</RolePill>}
      </div>
      {isParent && waitingForConsent.length > 0 ? (
        <Card role="status" className="space-y-2 border-brand">
          <p className="font-semibold">{s.waitingForConsent(waitingForConsent.join(', '))}</p>
          <Link
            to="/parent"
            className="inline-flex min-h-11 items-center rounded-full bg-brand px-6 font-semibold text-on-brand"
          >
            {s.giveConsent}
          </Link>
        </Card>
      ) : null}
      {isParent ? (
        // Parents do not earn XP or badges, so their dashboard skips the student widgets (UX review).
        <Card className="space-y-2">
          <p>{s.parentIntro}</p>
          <Link
            to="/parent"
            className="inline-flex min-h-11 items-center rounded-full bg-brand px-6 font-semibold text-on-brand"
          >
            {s.parentLink}
          </Link>
        </Card>
      ) : null}
      <Card role="region" aria-labelledby="next-debate" className="space-y-2">
        <h2 id="next-debate">{s.nextDebate}</h2>
        {nextDebate ? (
          // Stacked: motion, then time, then the button, each on its own line (Kashvi, 2026-12-17).
          <dl className="flex flex-col gap-3">
            <div>
              <dt className="text-sm font-semibold uppercase tracking-[1px] text-ink-muted">
                {s.motionLabel}
              </dt>
              <dd className="text-lg font-bold">{nextDebate.motion ?? s.motionTbc}</dd>
            </div>
            <div>
              <dt className="text-sm font-semibold uppercase tracking-[1px] text-ink-muted">
                {s.whenLabel}
              </dt>
              <dd>
                <time dateTime={nextDebate.startsAt}>
                  {/* Same IST time and label as the Debates pages, whatever the device's time zone (UX review). */}
                  {formatIst(nextDebate.startsAt)}
                </time>
              </dd>
            </div>
            <div>
              <Link
                to={`/debates/${nextDebate.id}`}
                className="inline-flex min-h-11 items-center rounded-full bg-brand px-6 font-semibold text-on-brand"
              >
                {s.seeDebate}
              </Link>
            </div>
          </dl>
        ) : (
          <div className="space-y-2">
            <p className="text-muted">{s.noDebate}</p>
            <Link
              to="/debates"
              className="inline-flex min-h-11 items-center font-semibold underline"
            >
              {s.browse}
            </Link>
          </div>
        )}
      </Card>
      {isParent ? null : (
        <>
          <Card role="region" aria-labelledby="progress" className="space-y-2">
            <h2 id="progress">{s.progress}</h2>
            <dl className="flex flex-wrap gap-8">
              <div>
                <dt className="flex items-center gap-1 text-muted">
                  <Star aria-hidden="true" size={20} className="text-accent-gold" />
                  {s.xp}
                  <InfoTip label={s.xpInfoLabel}>{s.xpInfo}</InfoTip>
                </dt>
                <dd className="text-2xl font-bold">{xp}</dd>
              </div>
              <div>
                <dt className="flex items-center gap-1 text-muted">
                  <Flame aria-hidden="true" size={20} className="text-brand-text" />
                  {s.streak}
                  <InfoTip label={s.streakInfoLabel}>{s.streakInfo}</InfoTip>
                </dt>
                <dd>{streakWeeks > 0 ? s.streakWeeks(streakWeeks) : s.streakNone}</dd>
              </div>
            </dl>
            <EngagementLinks />
          </Card>
          {onFreeze ? <FreezeCard onFreeze={onFreeze} /> : null}
          <Card role="region" aria-labelledby="badges" className="space-y-2">
            <h2 id="badges">{s.badges}</h2>
            {badges.length === 0 ? (
              <p className="text-muted">{es.badges.none}</p>
            ) : (
              <BadgeList badges={badges} layout="row" />
            )}
          </Card>
          <Card role="region" aria-labelledby="todo" className="space-y-2">
            <h2 id="todo">{s.todo}</h2>
            <ul className="divide-y divide-border">
              {s.todoItems.map((t) => (
                <li key={t.label}>
                  <Link
                    to={t.to}
                    className="flex min-h-11 items-center justify-between font-medium"
                  >
                    {t.label}
                    <ChevronRight aria-hidden="true" size={20} />
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        </>
      )}
    </div>
  );
}
