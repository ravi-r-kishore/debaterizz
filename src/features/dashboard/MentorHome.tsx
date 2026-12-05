// View: the mentor's home on /me.
import { Link } from 'react-router-dom';
import { Card } from '../../components/ui';
import { mentorStrings as s } from './mentorStrings';

export interface MentorDebate {
  id: string;
  startsAt: string;
  motion: string;
}
export interface MentorDossier {
  id: string;
  motion: string;
  statusWord: string;
}

/** Mentor home: rostered debates, their own dossiers, a how-to-help line. No XP, streak or badges. */
export function MentorHome({ debates, dossiers }: { debates: MentorDebate[]; dossiers: MentorDossier[] }) {
  return (
    <div className="space-y-6">
      <h1>{s.title}</h1>
      <Card role="region" aria-labelledby="mentor-debates" className="space-y-2">
        <h2 id="mentor-debates">{s.debates}</h2>
        {debates.length === 0 ? (
          <p className="text-muted">{s.noDebates}</p>
        ) : (
          <ul className="space-y-2">
            {debates.map((d) => (
              <li key={d.id}>
                <Link to={`/debates/${d.id}`} className="inline-flex min-h-11 items-center font-semibold underline">
                  {d.motion}
                </Link>
                <span className="block text-muted">
                  <time dateTime={d.startsAt}>
                    {new Date(d.startsAt).toLocaleString('en-IN', { dateStyle: 'full', timeStyle: 'short' })}
                  </time>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card role="region" aria-labelledby="mentor-dossiers" className="space-y-2">
        <h2 id="mentor-dossiers">{s.dossiers}</h2>
        {dossiers.length === 0 ? (
          <p className="text-muted">{s.noDossiers}</p>
        ) : (
          <ul className="space-y-2">
            {dossiers.map((d) => (
              <li key={d.id}>
                <Link to={`/dossiers/${d.id}`} className="font-semibold underline">
                  {d.motion}
                </Link>
                <span className="block text-muted">{d.statusWord}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card role="region" aria-labelledby="mentor-help" className="space-y-2">
        <h2 id="mentor-help">{s.help}</h2>
        <p>{s.helpText}</p>
      </Card>
    </div>
  );
}
