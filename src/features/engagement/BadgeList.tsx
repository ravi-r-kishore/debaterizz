import { Lock, Award } from 'lucide-react';
import { Card } from '../../components/ui';
import type { BadgeRow } from './api';
import { engagementStrings as s } from './strings';

/** The one badge list (T-183), used by the dashboard and the gallery. Earned is bright; locked is dimmed and says "Not yet". */
export function BadgeList({ badges, headingLevel = 'h2' }: { badges: BadgeRow[]; headingLevel?: 'h2' | 'h3' }) {
  const Name = headingLevel;
  return (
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
              <Name className="text-lg">{b.name}</Name>
              <p className="text-muted">{b.description}</p>
              <p className="text-sm font-semibold">{b.earned ? s.badges.earned : s.badges.locked}</p>
            </div>
          </Card>
        </li>
      ))}
    </ul>
  );
}
