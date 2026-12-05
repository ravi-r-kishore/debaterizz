// Simple pages: a plain app-name page, "coming soon" and "not found".
import { EmptyState, HomeLink } from './States';
import { shellStrings as s } from './strings';
import { strings } from '../../app/strings';

export function HomePage() {
  return (
    <div className="space-y-2">
      <h1>{strings.appName}</h1>
      <p className="text-muted">{strings.tagline}</p>
    </div>
  );
}

export function ComingSoonPage() {
  return (
    <div className="space-y-4">
      <h1>{s.comingSoonTitle}</h1>
      <EmptyState title={s.emptyTitle} body={s.comingSoonBody} />
    </div>
  );
}

export function NotFoundPage() {
  return (
    <div>
      <h1>{s.notFoundTitle}</h1>
      <p className="mt-2 text-muted">{s.notFoundBody}</p>
      <HomeLink />
    </div>
  );
}
