import { useState } from 'react';
import { Button, Card } from '../../components/ui';
import type { HiddenItem, OldReport, Takedown } from './api';
import { hiddenStrings as s } from './strings';

export interface HiddenActions {
  hidden: HiddenItem[];
  takedowns: Takedown[];
  over48: OldReport[];
  onReview: (id: number, decision: 'confirm' | 'restore' | 'escalate') => Promise<boolean>;
  onConfirmTakedown: (id: number) => Promise<boolean>;
  onCancelTakedown: (id: number) => Promise<boolean>;
}

export function Hidden(a: HiddenActions) {
  const [msg, setMsg] = useState<{ kind: 'alert' | 'status'; text: string } | null>(null);
  const go = async (fn: () => Promise<boolean>) =>
    setMsg((await fn()) ? { kind: 'status', text: s.done } : { kind: 'alert', text: s.failed });
  return (
    <div className="space-y-6">
      <h1>{s.title}</h1>
      <p className="text-muted">{s.intro}</p>
      {msg ? <p role={msg.kind}>{msg.text}</p> : null}
      <Card className="space-y-3">
        <h2>{s.hiddenTitle}</h2>
        {a.hidden.length === 0 ? <p className="text-muted">{s.none}</p> : null}
        <ul className="space-y-4">
          {a.hidden.map((h) => (
            <li key={h.id} className="space-y-2">
              <p className="text-muted">
                {h.item_type}. {s.hiddenLine(h.council_name, h.days_waiting)}. {s.reasonLabel(h.reason)}
              </p>
              {h.item_text ? <p className="whitespace-pre-wrap">{h.item_text}</p> : null}
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => void go(() => a.onReview(h.id, 'confirm'))}>{s.confirm}</Button>
                <Button variant="secondary" onClick={() => void go(() => a.onReview(h.id, 'restore'))}>
                  {s.restore}
                </Button>
                <Button variant="secondary" onClick={() => void go(() => a.onReview(h.id, 'escalate'))}>
                  {s.escalate}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </Card>
      <Card className="space-y-3">
        <h2>{s.takedownTitle}</h2>
        {a.takedowns.length === 0 ? <p className="text-muted">{s.none}</p> : null}
        <ul className="space-y-3">
          {a.takedowns.map((t) => (
            <li key={t.id} className="space-y-2">
              <p>{s.takedownLine(t.item_type, t.reason)}</p>
              {t.mine ? <p className="text-muted">{s.yourRequest}</p> : null}
              <div className="flex flex-wrap gap-2">
                <Button disabled={t.mine} onClick={() => void go(() => a.onConfirmTakedown(t.id))}>
                  {s.confirmTakedown}
                </Button>
                <Button variant="secondary" onClick={() => void go(() => a.onCancelTakedown(t.id))}>
                  {s.cancelTakedown}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </Card>
      <Card className="space-y-3">
        <h2>{s.overTitle}</h2>
        {a.over48.length === 0 ? <p className="text-muted">{s.none}</p> : null}
        <ul className="space-y-2">
          {a.over48.map((r) => (
            <li key={r.id}>
              {s.overLine(r.item_type, r.category, r.age_hours)}
              {r.must_escalate ? <strong> {s.mustEscalate}</strong> : null}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
