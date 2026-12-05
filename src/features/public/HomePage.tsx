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

const doorClass =
  'flex min-h-12 items-center justify-center rounded-full border px-6 py-3 text-center font-semibold';

function Doors({ label }: { label: string }) {
  return (
    <nav aria-label={label} className="flex flex-col gap-3 pt-2 sm:flex-row">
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
      <header className="relative overflow-hidden rounded-panel bg-bg">
        <picture>
          <source media="(min-width: 768px)" srcSet={hd.src} width={hd.width} height={hd.height} />
          <img
            src={hm.src}
            width={hm.width}
            height={hm.height}
            alt=""
            loading="eager"
            fetchPriority="high"
            className="block w-full object-cover md:absolute md:inset-0 md:h-full md:object-[80%_center]"
          />
        </picture>
        <div className="relative space-y-3 p-6 sm:p-10 md:max-w-[45%] md:py-16">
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
      <section data-testid="closing-band" className="relative overflow-hidden rounded-panel bg-bg">
        <Art name="cta-band" className="absolute inset-0 h-full w-full object-cover" />
        <div className="relative space-y-3 p-6 sm:p-10 md:max-w-[50%]">
          <h2>{s.home.closingTitle}</h2>
          <Doors label={s.home.closingLabel} />
        </div>
      </section>
    </div>
  );
}
