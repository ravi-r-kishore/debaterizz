import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { getSupabase } from '../../lib/supabase';
import { Card } from '../../components/ui/Card';
import { publicStrings as s } from './strings';

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/** The rotating word. Stays on the first word when the visitor prefers reduced motion. */
function RotatingWord() {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (prefersReducedMotion()) return;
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

/** Counts up once when scrolled into view. The final number is always what is shown at rest. */
function CountUp({ value }: { value: number }) {
  const ref = useRef<HTMLElement>(null);
  const [animate] = useState(
    () => !prefersReducedMotion() && typeof IntersectionObserver !== 'undefined',
  );
  const [progress, setProgress] = useState(animate ? 0 : 1);
  useEffect(() => {
    const el = ref.current;
    if (!animate || !el) return;
    let frame = 0;
    const obs = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      obs.disconnect();
      const start = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, (now - start) / 800);
        setProgress(t);
        if (t < 1) frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    });
    obs.observe(el);
    return () => {
      obs.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [animate]);
  return (
    <dd ref={ref} className="text-3xl font-bold">
      {Math.round(value * progress)}
    </dd>
  );
}

function Totals() {
  const q = useQuery({
    queryKey: ['public-totals'],
    queryFn: async () => {
      const { data, error } = await getSupabase().rpc('public_totals');
      if (error) throw error;
      const row = Array.isArray(data) ? data[0] : data;
      return row as { debates_held: number; dossiers_published: number };
    },
    retry: false,
  });
  if (!q.data) return null;
  return (
    <section aria-label={s.home.totalsLabel}>
      <dl className="flex gap-10">
        <div>
          <CountUp value={q.data.debates_held} />
          <dt className="text-muted">{s.home.debatesHeld}</dt>
        </div>
        <div>
          <CountUp value={q.data.dossiers_published} />
          <dt className="text-muted">{s.home.dossiersPublished}</dt>
        </div>
      </dl>
    </section>
  );
}

const doorClass =
  'flex min-h-11 items-center justify-center rounded-full border px-6 py-2 text-center font-semibold';

/** The home page stays in the first load; the other public pages load on demand (see App.tsx). */
export function PublicHomePage() {
  return (
    <div className="space-y-10">
      <header className="space-y-3 rounded-panel bg-surface-2 p-6 sm:p-10">
        <h1>{s.home.heading}</h1>
        <p className="text-lg">{s.home.sub}</p>
        <p>
          {s.home.rotatingLead} <RotatingWord />
        </p>
        <nav aria-label={s.home.doorsLabel} className="flex flex-col gap-3 pt-2 sm:flex-row">
          <Link
            to="/signup?as=parent"
            className={`${doorClass} border-transparent bg-brand text-on-brand`}
          >
            {s.home.doorParent}
          </Link>
          <Link
            to="/signup?as=invite"
            className={`${doorClass} border-border bg-surface text-text`}
          >
            {s.home.doorInvite}
          </Link>
          <Link to="/login" className={`${doorClass} border-border bg-surface text-text`}>
            {s.home.doorLogin}
          </Link>
        </nav>
      </header>
      <section className="space-y-3">
        <h2>{s.home.howTitle}</h2>
        <ol className="grid gap-4 sm:grid-cols-3">
          {s.home.how.map((c, n) => (
            <li key={c.title}>
              <Card data-testid="how-card" className="h-full space-y-1">
                <p className="text-sm font-semibold text-muted">{n + 1}</p>
                <h3>{c.title}</h3>
                <p>{c.text}</p>
              </Card>
            </li>
          ))}
        </ol>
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
      <Totals />
    </div>
  );
}
