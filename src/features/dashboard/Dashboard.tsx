import { Link } from 'react-router-dom';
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
}

/** Student dashboard (PRD 12): next debate, then XP and streak, then things to do. No unread-count badges. */
export function Dashboard({ nextDebate, xp, streakWeeks }: DashboardProps) {
  return (
    <div className="space-y-6">
      <h1>{s.title}</h1>
      <section aria-labelledby="next-debate" className="space-y-2">
        <h2 id="next-debate">{s.nextDebate}</h2>
        {nextDebate ? (
          <div className="space-y-1">
            <p className="font-bold">{nextDebate.motion ?? s.motionTbc}</p>
            <p className="text-muted">
              <time dateTime={nextDebate.startsAt}>
                {new Date(nextDebate.startsAt).toLocaleString('en-IN', {
                  dateStyle: 'full',
                  timeStyle: 'short',
                })}
              </time>
            </p>
            <Link to={`/debates/${nextDebate.id}`}>{s.seeDebate}</Link>
          </div>
        ) : (
          <p className="text-muted">{s.noDebate}</p>
        )}
      </section>
      <section aria-labelledby="progress" className="space-y-2">
        <h2 id="progress">{s.progress}</h2>
        <dl className="flex gap-8">
          <div>
            <dt className="text-muted">{s.xp}</dt>
            <dd className="text-2xl font-bold">{xp}</dd>
          </div>
          <div>
            <dt className="text-muted">{s.streak}</dt>
            <dd>{streakWeeks > 0 ? s.streakWeeks(streakWeeks) : s.streakNone}</dd>
          </div>
        </dl>
      </section>
      <section aria-labelledby="todo" className="space-y-2">
        <h2 id="todo">{s.todo}</h2>
        <ul className="list-disc space-y-1 pl-6">
          {s.todoItems.map((t) => (
            <li key={t.label}>
              <Link to={t.to}>{t.label}</Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
