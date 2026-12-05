// Page: / for visitors. Part of the first load; every other page loads on demand.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Card } from '../../components/ui/Card';
import { Eyebrow } from '../../components/ui/Eyebrow';
import { Art } from '../../components/art/Art';
import { artFiles, type ArtName } from '../../components/art/artMap';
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
    <strong data-testid="rotating-word" className="text-brand">
      {s.home.rotating[i]}
    </strong>
  );
}

// Doors keep their natural width and wrap to a new line as a whole, so a door never squeezes
// into a tall narrow pill (UX review 2026-12-05). On phones they stack full width.
const doorClass =
  'flex min-h-12 items-center justify-center rounded-full border px-6 py-3 text-center font-semibold sm:flex-auto';

function Doors({ label }: { label: string }) {
  return (
    <nav aria-label={label} className="flex flex-col gap-3 pt-2 sm:flex-row sm:flex-wrap">
      <Link
        to="/signup?as=parent"
        className={`${doorClass} border-transparent bg-brand text-on-brand shadow-glow`}
      >
        {s.home.doorParent}
      </Link>
      <Link to="/signup?as=invite" className={`${doorClass} border-border bg-transparent text-text`}>
        {s.home.doorInvite}
      </Link>
      <Link to="/login" className={`${doorClass} border-border bg-transparent text-text`}>
        {s.home.doorLogin}
      </Link>
    </nav>
  );
}

/** The home page stays in the first load; the other public pages load on demand (see App.tsx). */
export function PublicHomePage() {
  const hm = artFiles['hero-mobile'];
  const hd = artFiles['hero-desktop'];
  return (
    <div className="space-y-16">
      {/* Text and art sit side by side on wider screens (art on the right), and the art sits above
          the text on phones, so the words never lie on top of the picture. */}
      <header
        data-testid="hero"
        className="overflow-hidden rounded-panel border border-border bg-bg md:grid md:grid-cols-2 md:items-stretch"
      >
        <picture className="block md:order-last">
          <source media="(min-width: 768px)" srcSet={hd.src} width={hd.width} height={hd.height} />
          <img
            src={hm.src}
            width={hm.width}
            height={hm.height}
            alt=""
            loading="eager"
            fetchPriority="high"
            className="block w-full object-cover md:h-full md:min-h-[24rem] md:object-[80%_center]"
          />
        </picture>
        <div className="space-y-3 p-6 sm:p-10 md:self-center md:py-14">
          <Eyebrow>{s.home.eyebrow}</Eyebrow>
          <h1>{s.home.heading}</h1>
          <p className="text-lg">{s.home.sub}</p>
          <p>
            {s.home.rotatingLead} <RotatingWord />
          </p>
          <Doors label={s.home.doorsLabel} />
        </div>
      </header>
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
        <ul className="grid gap-4 sm:grid-cols-3">
          {s.home.badges.map((b) => (
            <li key={b.title}>
              <Card data-testid="badge-card" className="h-full space-y-2">
                <Art name={b.art as ArtName} className="h-20 w-20" />
                <h3>{b.title}</h3>
              </Card>
            </li>
          ))}
        </ul>
      </section>
      <section className="space-y-3">
        <h2>{s.home.forTitle}</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Card className="space-y-1 border-l-4 border-l-prop">
            <h3>{s.home.forStudents.title}</h3>
            <p>{s.home.forStudents.text}</p>
          </Card>
          <Card className="space-y-1 border-l-4 border-l-opp">
            <h3>{s.home.forMentors.title}</h3>
            <p>{s.home.forMentors.text}</p>
          </Card>
        </div>
      </section>
      <section className="space-y-3">
        <h2>{s.home.upcomingTitle}</h2>
        <Card className="space-y-1">
          <p>{s.home.upcomingEmpty}</p>
          <p className="text-muted">{s.home.upcomingNote}</p>
        </Card>
      </section>
      <section className="space-y-3 rounded-panel bg-surface p-6">
        <h2>{s.home.safetyTitle}</h2>
        <ul className="list-disc space-y-1 pl-5">
          {s.home.safety.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
      </section>
      <Totals />
      <section
        data-testid="closing-band"
        className="overflow-hidden rounded-panel border border-border bg-bg md:grid md:grid-cols-2 md:items-stretch"
      >
        <Art
          name="cta-band"
          className="block aspect-[2/1] w-full object-cover md:order-last md:aspect-auto md:h-full md:object-[80%_center]"
        />
        <div className="space-y-3 p-6 sm:p-10 md:self-center">
          <h2>{s.home.closingTitle}</h2>
          <Doors label={s.home.closingLabel} />
        </div>
      </section>
    </div>
  );
}
