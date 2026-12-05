// View: the badge gallery on /me/badges.
import type { BadgeRow } from './api';
import { BadgeList } from './BadgeList';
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
        <BadgeList badges={badges} />
      )}
    </div>
  );
}
