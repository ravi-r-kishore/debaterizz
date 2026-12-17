// The one badge list (T-183), used by the dashboard (a sideways scroll row) and the gallery (a grid).
// Each badge shows its art; locked badges are greyed with a CSS filter and say "Not yet" in words.
// Tapping a badge opens it up close with a short spin-in animation (Kashvi, 2026-12-17).
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Award } from 'lucide-react';
import { Dialog } from '../../components/ui';
import { Art } from '../../components/art/Art';
import type { BadgeRow } from './api';
import { badgeById, badgeCatalog } from './badgeCatalog';
import { engagementStrings as s } from './strings';

const order = new Map(badgeCatalog.map((b, i) => [b.id, i]));

/** Catalogue order, so the row reads the same for everyone. Unknown ids go last. */
export function sortBadges(badges: BadgeRow[]): BadgeRow[] {
  return [...badges].sort((a, b) => (order.get(a.id) ?? 99) - (order.get(b.id) ?? 99));
}

function BadgeArt({ badge, size, reveal = false }: { badge: BadgeRow; size: string; reveal?: boolean }) {
  const info = badgeById.get(badge.id);
  const look = `${size} rounded-full ${badge.earned ? '' : 'grayscale opacity-60'} ${reveal ? 'badge-reveal' : ''}`;
  return info ? (
    <Art name={info.art} className={look} />
  ) : (
    <span className={`inline-flex items-center justify-center bg-surface-raised ${look}`}>
      <Award aria-hidden="true" size={32} className="text-accent-gold" />
    </span>
  );
}

export function BadgeList({
  badges,
  layout = 'grid',
}: {
  badges: BadgeRow[];
  layout?: 'grid' | 'row';
}) {
  const [open, setOpen] = useState<BadgeRow | null>(null);
  const list =
    layout === 'row'
      ? 'flex snap-x gap-3 overflow-x-auto pb-2'
      : 'grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4';
  return (
    <>
      <ul className={list} aria-label={layout === 'row' ? s.badges.rowLabel : undefined}>
        {sortBadges(badges).map((b) => (
          <li key={b.id} className={layout === 'row' ? 'w-28 shrink-0 snap-start' : ''}>
            <button
              type="button"
              aria-label={s.badges.open(b.name)}
              onClick={() => setOpen(b)}
              className="flex w-full flex-col items-center gap-1 rounded-card p-2 text-center hover:bg-surface-raised"
            >
              <BadgeArt badge={b} size={layout === 'row' ? 'h-20 w-20' : 'h-24 w-24'} />
              <span className="text-base font-semibold">{b.name}</span>
              {layout === 'grid' ? (
                <span className="text-sm text-muted">{badgeById.get(b.id)?.how ?? b.description}</span>
              ) : null}
              <span className={`text-sm font-semibold ${b.earned ? 'text-accent-gold' : 'text-muted'}`}>
                {b.earned ? s.badges.earned : s.badges.locked}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <Dialog title={open?.name ?? ''} open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        {open ? (
          <div className="space-y-3 text-center">
            <BadgeArt badge={open} size="mx-auto h-48 w-48" reveal />
            <p className="font-semibold">{open.earned ? s.badges.earnedNote : s.badges.lockedNote}</p>
            <p className="text-sm font-semibold uppercase tracking-[1px] text-ink-muted">{s.badges.howTitle}</p>
            <p>{badgeById.get(open.id)?.how ?? open.description}</p>
            <Link to="/badges-and-xp" className="inline-flex min-h-11 items-center font-semibold text-brand-text underline">
              {s.badges.howAll}
            </Link>
          </div>
        ) : null}
      </Dialog>
    </>
  );
}
