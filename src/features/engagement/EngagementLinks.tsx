// Links from the dashboard to badges and the leaderboard.
import { Link } from 'react-router-dom';
import { engagementStrings as s } from './strings';

export function EngagementLinks() {
  return (
    <p className="flex flex-wrap gap-6">
      <Link to="/me/badges" className="inline-flex min-h-11 items-center font-semibold underline">
        {s.links.badges}
      </Link>
      <Link to="/leaderboard" className="inline-flex min-h-11 items-center font-semibold underline">
        {s.links.leaderboard}
      </Link>
    </p>
  );
}
