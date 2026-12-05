// View: the Operator and Deputy seats, and the banner shown until a Deputy exists.
import { useState } from 'react';
import { Button, Card } from '../../components/ui';
import type { SeatName, SeatRow } from './api';
import { seatStrings as s } from './strings';

export interface SeatsActions {
  seats: SeatRow[];
  onAdd: (profile: string, seat: SeatName) => Promise<boolean>;
  onRemove: (profile: string) => Promise<boolean>;
}

export function DeputyBanner({ needed }: { needed: boolean }) {
  return needed ? (
    <p role="alert" className="rounded-card border border-danger bg-surface p-3 font-semibold">
      {s.bannerText}
    </p>
  ) : null;
}

const selectClass = 'min-h-11 rounded-card border border-border bg-surface px-3';

export function Seats({ seats, onAdd, onRemove }: SeatsActions) {
  const [msg, setMsg] = useState<{ kind: 'alert' | 'status'; text: string } | null>(null);
  const [pick, setPick] = useState('');
  const [seat, setSeat] = useState<SeatName>('operator');
  const [asking, setAsking] = useState<string | null>(null);
  const holders = seats.filter((r) => r.seat !== null);
  const candidates = seats.filter((r) => r.seat === null);
  // Remove is only offered once a third adult holds a seat: add first, then remove (never fewer than two).
  const canRemove = holders.length >= 3;
  const go = async (fn: () => Promise<boolean>) => {
    setMsg((await fn()) ? { kind: 'status', text: s.done } : { kind: 'alert', text: s.failed });
    setAsking(null);
  };
  return (
    <div className="space-y-6">
      <h1>{s.title}</h1>
      <p className="text-muted">{s.intro}</p>
      <DeputyBanner needed={!holders.some((r) => r.seat === 'deputy')} />
      {msg ? <p role={msg.kind}>{msg.text}</p> : null}
      <Card className="space-y-3">
        <h2>{s.seatsTitle}</h2>
        {!canRemove ? <p className="text-muted">{s.addFirst}</p> : null}
        <ul className="space-y-3">
          {holders.map((r) => (
            <li key={r.profile_id} className="space-y-2">
              <p>{s.seatLine(r.display_name, r.seat ?? 'operator', r.is_me)}</p>
              {r.is_me ? null : asking === r.profile_id ? (
                <div className="flex flex-wrap gap-2">
                  <Button onClick={() => void go(() => onRemove(r.profile_id))}>{s.confirmRemove}</Button>
                  <Button variant="secondary" onClick={() => setAsking(null)}>
                    {s.cancel}
                  </Button>
                </div>
              ) : (
                <Button variant="secondary" disabled={!canRemove} onClick={() => setAsking(r.profile_id)}>
                  {s.removeFor(r.display_name)}
                </Button>
              )}
            </li>
          ))}
        </ul>
      </Card>
      <Card className="space-y-3">
        <h2>{s.addTitle}</h2>
        {candidates.length === 0 ? (
          <p className="text-muted">{s.noCandidates}</p>
        ) : (
          <div className="space-y-3">
            <label className="block">
              {s.pickAdult}
              <select className={`${selectClass} block`} value={pick} onChange={(e) => setPick(e.target.value)}>
                <option value="">{s.choose}</option>
                {candidates.map((r) => (
                  <option key={r.profile_id} value={r.profile_id}>
                    {r.display_name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              {s.pickSeat}
              <select className={`${selectClass} block`} value={seat} onChange={(e) => setSeat(e.target.value as SeatName)}>
                <option value="operator">{s.seatOperator}</option>
                <option value="deputy">{s.seatDeputy}</option>
              </select>
            </label>
            <Button disabled={!pick} onClick={() => void go(() => onAdd(pick, seat))}>
              {s.add}
            </Button>
          </div>
        )}
      </Card>
    </div>
  );
}
