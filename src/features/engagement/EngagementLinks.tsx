// Links from the dashboard to badges and the leaderboard: black buttons with a grey outline and
// white text, like "Pause my streak this week" (Kashvi, 2026-12-17).
import { Link } from 'react-router-dom';
import { engagementStrings as s } from './strings';

const buttonLink =
  'inline-flex min-h-11 items-center rounded-full border border-border bg-bg px-6 font-semibold text-text hover:bg-surface-raised';

export function EngagementLinks() {
  return (
    <p className="flex flex-wrap gap-3">
      <Link to="/me/badges" className={buttonLink}>
        {s.links.badges}
      </Link>
      <Link to="/leaderboard" className={buttonLink}>
        {s.links.leaderboard}
      </Link>
    </p>
  );
}
