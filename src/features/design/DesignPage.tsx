import { useState } from 'react';
import {
  Button,
  Card,
  Chip,
  ConfirmDialog,
  Dialog,
  EmptyState,
  Field,
  Menu,
  SideBadge,
  Spinner,
  StatusChip,
  Tabs,
} from '../../components/ui';
import { designStrings as s } from './strings';

const swatches = ['brand', 'prop', 'opp', 'success', 'warning', 'danger', 'xp'] as const;
const neutrals = ['bg', 'surface', 'surface-2', 'border', 'text', 'text-muted'] as const;
const statuses = ['live', 'upcoming', 'past', 'pending', 'approved', 'rejected'] as const;
const widths = [
  { label: s.width375, px: 375 },
  { label: s.width1024, px: 1024 },
  { label: s.widthFull, px: 0 },
] as const;

/** Dev-only token and component gallery (PRD 12.11 rule 4): light, dark, 375 px and 1024 px. */
export function DesignPage() {
  const [dark, setDark] = useState(false);
  const [width, setWidth] = useState<number>(0);
  const [pressed, setPressed] = useState(true);
  return (
    <div className={dark ? 'dark' : ''}>
      <main className="min-h-screen bg-bg p-6 text-text">
        <div
          className="mx-auto max-w-page space-y-8"
          style={width ? { maxWidth: `${width}px` } : undefined}
        >
          <h1>{s.title}</h1>
          <div className="flex flex-wrap gap-3">
            <Button onClick={() => setDark(!dark)}>{dark ? s.useLight : s.useDark}</Button>
            {widths.map((w) => (
              <Chip key={w.label} pressed={width === w.px} onToggle={() => setWidth(w.px)}>
                {w.label}
              </Chip>
            ))}
          </div>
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
            <h3>{s.h3}</h3>
            <h4>{s.h4}</h4>
            <p>{s.body}</p>
            <p className="text-sm text-muted">{s.caption}</p>
            <p className="tabular text-5xl font-bold">12:34</p>
          </section>
          <section aria-labelledby="buttons" className="space-y-3">
            <h2 id="buttons">{s.buttons}</h2>
            <div className="flex flex-wrap gap-3">
              <Button>{s.primary}</Button>
              <Button variant="secondary">{s.secondary}</Button>
              <Button variant="danger">{s.danger}</Button>
              <Button loading>{s.saving}</Button>
              <Button disabled>{s.disabled}</Button>
              <Spinner />
            </div>
            <div className="flex flex-wrap gap-3">
              <Chip pressed={pressed} onToggle={() => setPressed(!pressed)}>
                {s.chip}
              </Chip>
              <Menu
                label={s.menu}
                items={[
                  { id: 'a', label: s.menuA, onSelect: () => undefined },
                  { id: 'b', label: s.menuB, onSelect: () => undefined },
                ]}
              />
            </div>
          </section>
          <section aria-labelledby="forms" className="max-w-reading space-y-3">
            <h2 id="forms">{s.forms}</h2>
            <Field label={s.fieldLabel} hint={s.fieldHint} />
            <Field label={s.fieldErrLabel} error={s.fieldError} />
          </section>
          <section aria-labelledby="status" className="space-y-3">
            <h2 id="status">{s.status}</h2>
            <div className="flex flex-wrap gap-3">
              {statuses.map((k) => (
                <StatusChip key={k} status={k} />
              ))}
              <SideBadge side="prop" />
              <SideBadge side="opp" />
            </div>
          </section>
          <section aria-labelledby="comps" className="space-y-3">
            <h2 id="comps">{s.components}</h2>
            <Card>{s.card}</Card>
            <Tabs
              label={s.tabsLabel}
              tabs={[
                { id: 'one', label: s.tabOne, content: <p>{s.tabOneBody}</p> },
                { id: 'two', label: s.tabTwo, content: <p>{s.tabTwoBody}</p> },
              ]}
            />
            <div className="flex flex-wrap gap-3">
              <Dialog title={s.dialogTitle} trigger={<Button variant="secondary">{s.dialog}</Button>}>
                <p>{s.dialogBody}</p>
              </Dialog>
              <ConfirmDialog
                title={s.confirmTitle}
                body={s.confirmBody}
                confirmLabel={s.confirmYes}
                cancelLabel={s.confirmNo}
                onConfirm={() => undefined}
                trigger={<Button variant="danger">{s.confirm}</Button>}
              />
            </div>
            <EmptyState title={s.emptyTitle} body={s.emptyBody} />
            <div className="rounded-panel border border-border bg-surface-2 p-4 shadow-modal">
              {s.panel}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
