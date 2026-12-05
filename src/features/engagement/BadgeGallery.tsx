// View: the badge gallery on /me/badges.
import { Lock, Award } from 'lucide-react';
import { Card } from '../../components/ui';
import type { BadgeRow } from './api';
import { engagementStrings as s } from './strings';

/** Earned badges are bright; locked ones are dimmed and also say "Not yet" in words. */
export function BadgeGallery({ badges }: { badges: BadgeRow[] }) {
  return (
    <div className="space-y-6">
      <h1>{s.badges.title}</h1>
      <p className="text-muted">{s.badges.intro}</p>
      {badges.length === 0 ? (
        <p className="text-muted">{s.badges.none}</p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {badges.map((b) => (
            <li key={b.id}>
              <Card className={`flex gap-3 ${b.earned ? '' : 'opacity-80'}`}>
                {b.earned ? (
                  <Award aria-hidden="true" size={32} className="shrink-0 text-brand" />
                ) : (
                  <Lock aria-hidden="true" size={32} className="shrink-0 text-muted" />
                )}
                <div>
                  <h2 className="text-lg">{b.name}</h2>
                  <p className="text-muted">{b.description}</p>
                  <p className="text-sm font-semibold">{b.earned ? s.badges.earned : s.badges.locked}</p>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
