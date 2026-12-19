// Page: / for visitors. Part of the first load; every other page loads on demand.
// Layout from Kashvi's review (2026-12-17): hero, numbers right under it, a big "Come and..." band,
// how it works, XP and badges, who it is for, safe by design as cards, then a closing card.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Ban, MessageSquareOff, ShieldCheck, Users } from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Eyebrow } from '../../components/ui/Eyebrow';
import { Art } from '../../components/art/Art';
import { artFiles, type ArtName } from '../../components/art/artMap';
import { badgeById } from '../engagement/badgeCatalog';
import Totals from './HomeTotals';
import { publicStrings as s } from './strings';

/** The rotating word. Stays on the first word when the visitor prefers reduced motion. */
function RotatingWord() {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const id = window.setInterval(
      () => setI((n) => (n + 1) % s.home.rotating.length),
      s.home.rotateMs,
    );
    return () => window.clearInterval(id);
  }, []);
  return (
    // A new key on each word replays the existing fade-up (no new animation).
    <strong
      key={i}
      data-testid="rotating-word"
      className="enter inline-block text-brand-text"
      style={{ textShadow: 'var(--glow-text)' }}
    >
      {s.home.rotating[i]}
    </strong>
  );
}

// Doors keep their natural width and wrap to a new line as a whole. On phones they stack full width.
const doorClass =
  'flex min-h-12 items-center justify-center rounded-full border px-6 py-3 text-center font-semibold sm:flex-auto sm:flex-none';

function Doors({ label }: { label: string }) {
  return (
    <nav aria-label={label} className="flex flex-col gap-3 pt-2 sm:flex-row sm:flex-wrap">
      <Link
        to="/signup"
        className={`${doorClass} border-transparent bg-brand text-on-brand shadow-glow`}
      >
        {s.home.doorJoin}
      </Link>
      <Link to="/login" className={`${doorClass} border-border bg-bg text-text`}>
        {s.home.doorLogin}
      </Link>
    </nav>
  );
}

const safetyIcon = { parent: Users, chat: MessageSquareOff, ads: Ban, check: ShieldCheck } as const;

/** The home page stays in the first load; the other public pages load on demand (see App.tsx). */
export function PublicHomePage() {
  const hm = artFiles['home-hero-mobile'];
  const hd = artFiles['home-hero'];
  return (
    <div className="space-y-16">
      {/* Text and art side by side from 1024 px (art on the right); art above the text on phones and tablets.
          Tablets used to squeeze the 16:9 art into a tall half column and show only a third of it (crop QA 2026-12-19). */}
      <header
        data-testid="hero"
        className="overflow-hidden rounded-panel border border-line bg-surface lg:grid lg:grid-cols-2 lg:items-stretch"
      >
        <picture className="block lg:order-last">
          <source media="(min-width: 768px)" srcSet={hd.src} width={hd.width} height={hd.height} />
          <img
            src={hm.src}
            width={hm.width}
            height={hm.height}
            alt=""
            loading="eager"
            fetchPriority="high"
            className="block w-full object-cover lg:h-full lg:min-h-[22rem] lg:object-right"
          />
        </picture>
        <div className="space-y-3 p-6 sm:p-10 lg:self-center lg:py-14">
          <Eyebrow>{s.home.eyebrow}</Eyebrow>
          <h1>{s.home.heading}</h1>
          <p className="text-lg text-muted">{s.home.sub}</p>
          <Doors label={s.home.doorsLabel} />
        </div>
      </header>

      <Totals />

      <section
        data-testid="come-band"
        aria-label={`${s.home.rotatingLead} ${s.home.rotating.join(', ')}`}
        className="relative flex flex-col overflow-hidden rounded-panel border border-line bg-surface md:aspect-[21/9] md:justify-center"
      >
        {/* Phones: the art sits under the words, not behind them. From md the box has the art's own 21:9
            shape, so the speakers keep their heads and feet (crop QA 2026-12-19). */}
        <Art
          name="come-band"
          className="order-last aspect-[2/1] w-full object-cover object-right [mask-image:linear-gradient(to_bottom,transparent,black_35%)] md:absolute md:inset-0 md:order-none md:aspect-auto md:h-full md:opacity-60 md:[mask-image:none]"
        />
        <p
          aria-hidden="true"
          className="relative px-6 pb-2 pt-10 text-4xl font-bold leading-tight sm:px-10 sm:pt-14 sm:text-5xl md:py-10 md:text-6xl"
        >
          {s.home.rotatingLead}
          <br />
          <RotatingWord />
        </p>
      </section>

      <section className="space-y-4">
        <h2>{s.home.howTitle}</h2>
        <ol className="grid gap-4 sm:grid-cols-3">
          {s.home.how.map((c, n) => (
            <li key={c.title}>
              <Card data-testid="how-card" className="h-full space-y-2">
                <Art name={s.home.stepArt[n] as ArtName} className="h-20 w-20 rounded-card" />
                <p className="text-sm font-semibold text-muted">{n + 1}</p>
                <h3>{c.title}</h3>
                <p>{c.text}</p>
              </Card>
            </li>
          ))}
        </ol>
      </section>

      <section className="space-y-4">
        <h2>{s.home.xpTitle}</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Card className="space-y-1">
            <h3>{s.home.xpPoints}</h3>
            <p className="text-muted">{s.home.xpPointsText}</p>
          </Card>
          <Card className="space-y-1">
            <h3>{s.home.badgesAre}</h3>
            <p className="text-muted">{s.home.badgesAreText}</p>
          </Card>
        </div>
        <ul className="flex gap-4 overflow-x-auto pb-2">
          {s.home.previewBadges.map((id) => {
            const b = badgeById.get(id)!;
            return (
              <li key={id} data-testid="badge-card" className="w-28 shrink-0 space-y-1 text-center">
                <Art name={b.art} className="mx-auto h-24 w-24 rounded-full" />
                <p className="text-sm font-semibold">{b.name}</p>
              </li>
            );
          })}
        </ul>
        <Link
          to="/badges-and-xp"
          className="inline-flex min-h-11 items-center rounded-full border border-border px-6 font-semibold hover:bg-surface-raised"
        >
          {s.home.xpLink}
        </Link>
      </section>

      <section className="space-y-4">
        <h2>{s.home.forTitle}</h2>
        <ul className="grid gap-4 sm:grid-cols-3">
          {s.home.forCards.map((c) => (
            <li key={c.title}>
              <Card className="h-full space-y-2">
                <Art
                  name={c.art as ArtName}
                  className="aspect-square w-full rounded-card object-cover"
                />
                <h3>{c.title}</h3>
                <p className="text-muted">{c.text}</p>
              </Card>
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-4">
        <div className="flex items-center gap-4">
          <Art name="safe-shield" className="h-24 w-24 shrink-0 rounded-card" />
          <div>
            <h2>{s.home.safetyTitle}</h2>
            <p className="text-muted">{s.home.safetyIntro}</p>
          </div>
        </div>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {s.home.safety.map((x) => {
            const Icon = safetyIcon[x.icon];
            return (
              <li key={x.title}>
                <Card data-testid="safety-card" className="h-full space-y-2">
                  <Icon aria-hidden="true" size={28} className="text-accent-gold" />
                  <h3 className="text-lg">{x.title}</h3>
                  <p className="text-muted">{x.text}</p>
                </Card>
              </li>
            );
          })}
        </ul>
      </section>

      {/* The picture sits right next to the text, not pushed to the far edge (Kashvi, 2026-12-17). */}
      <section
        data-testid="closing-band"
        className="mx-auto grid max-w-3xl items-center gap-6 overflow-hidden rounded-panel border border-line bg-surface p-6 sm:p-8 md:grid-cols-2"
      >
        <div className="space-y-3">
          <h2>{s.home.closingTitle}</h2>
          <p className="text-muted">{s.home.closingText}</p>
          <Doors label={s.home.closingLabel} />
        </div>
        <Art name="home-closing" className="mx-auto w-full max-w-xs rounded-card" />
      </section>
    </div>
  );
}
