import { useState } from 'react';
import { designStrings as s } from './strings';

const swatches = ['brand', 'prop', 'opp', 'success', 'warning', 'danger', 'xp'] as const;
const neutrals = ['bg', 'surface', 'surface-2', 'border', 'text', 'text-muted'] as const;

/** Dev-only token and component gallery (PRD 12.11 rule 4). */
export function DesignPage() {
  const [dark, setDark] = useState(false);
  return (
    <div className={dark ? 'dark' : ''}>
      <main className="min-h-screen bg-bg p-6 text-text">
        <div className="mx-auto max-w-page space-y-8">
          <h1>{s.title}</h1>
          <button
            type="button"
            onClick={() => setDark(!dark)}
            className="min-h-11 rounded-full bg-brand px-6 font-semibold text-on-brand"
          >
            {dark ? s.useLight : s.useDark}
          </button>
          <section aria-labelledby="colours" className="space-y-3">
            <h2 id="colours">{s.colours}</h2>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[...swatches, ...neutrals].map((n) => (
                <li
                  key={n}
                  className="rounded-card border border-border bg-surface p-3 shadow-card"
                >
                  <div
                    className="h-10 rounded-input border border-border"
                    style={{ background: `var(--${n})` }}
                  />
                  <p className="mt-2 text-sm">--{n}</p>
                </li>
              ))}
            </ul>
          </section>
          <section aria-labelledby="type" className="space-y-2">
            <h2 id="type">{s.type}</h2>
            <h1>{s.h1}</h1>
            <h2>{s.h2}</h2>
            <h3>{s.h3}</h3>
            <h4>{s.h4}</h4>
            <p>{s.body}</p>
            <p className="text-sm text-muted">{s.caption}</p>
            <p className="tabular text-5xl font-bold">12:34</p>
          </section>
          <section aria-labelledby="comps" className="space-y-3">
            <h2 id="comps">{s.components}</h2>
            <div className="flex flex-wrap gap-3">
              <span className="rounded-full bg-prop px-4 py-1 text-on-solid">■ {s.prop}</span>
              <span className="rounded-full bg-opp px-4 py-1 text-on-solid">● {s.opp}</span>
              <span className="rounded-full bg-success px-4 py-1 text-on-solid">{s.approved}</span>
              <span className="rounded-full bg-danger px-4 py-1 text-on-solid">{s.rejected}</span>
              <span className="rounded-full bg-warning px-4 py-1 text-on-amber">{s.pending}</span>
            </div>
            <div className="rounded-panel border border-border bg-surface-2 p-4 shadow-modal">
              {s.panel}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
