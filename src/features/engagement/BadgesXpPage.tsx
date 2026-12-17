// Page: /badges-and-xp (public). Explains XP, the weekly streak and how each of the 12 badges is earned.
import { Link } from 'react-router-dom';
import { Flame, Zap } from 'lucide-react';
import { Card } from '../../components/ui';
import { Art } from '../../components/art/Art';
import { badgeCatalog, xpRules, xpStrings as s } from './badgeCatalog';

export function BadgesXpPage() {
  return (
    <div className="space-y-10">
      <header className="mx-auto max-w-reading space-y-3">
        <h1>{s.title}</h1>
        <p className="text-lg text-muted">{s.intro}</p>
      </header>
      <div className="grid gap-4 md:grid-cols-2">
        <Card role="region" aria-labelledby="xp-rules" className="space-y-3">
          <h2 id="xp-rules" className="flex items-center gap-2 text-2xl">
            <Zap aria-hidden="true" size={22} className="text-accent-gold" />
            {s.xpTitle}
          </h2>
          <p className="text-muted">{s.xpText}</p>
          <ul className="divide-y divide-line">
            {xpRules.map((r) => (
              <li key={r.what} className="flex min-h-11 items-center justify-between gap-4">
                <span>{r.what}</span>
                <span className="font-semibold text-accent-gold">{s.points(r.points)}</span>
              </li>
            ))}
          </ul>
          <p className="text-sm text-muted">{s.xpNote}</p>
        </Card>
        <Card role="region" aria-labelledby="streak-rules" className="space-y-3">
          <h2 id="streak-rules" className="flex items-center gap-2 text-2xl">
            <Flame aria-hidden="true" size={22} className="text-brand-text" />
            {s.streakTitle}
          </h2>
          <p className="text-muted">{s.streakText}</p>
        </Card>
      </div>
      <section aria-labelledby="badge-rules" className="space-y-4">
        <h2 id="badge-rules">{s.badgesTitle}</h2>
        <p className="text-muted">{s.badgesText}</p>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {badgeCatalog.map((b) => (
            <li key={b.id}>
              <Card data-testid="badge-rule" className="flex h-full items-center gap-4">
                <Art name={b.art} className="h-20 w-20 shrink-0 rounded-full" />
                <div>
                  <h3 className="text-lg">{b.name}</h3>
                  <p className="text-muted">{b.how}</p>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      </section>
      <Link
        to="/signup"
        className="inline-flex min-h-12 items-center rounded-full bg-brand px-6 font-semibold text-on-brand shadow-glow"
      >
        {s.cta}
      </Link>
    </div>
  );
}
