import { useState } from 'react';
import { Button, Card, ConfirmDialog } from '../../components/ui';
import { ConsentSwitch } from './ConsentSwitch';
import type { ChildRow } from './api';
import { parentStrings as s } from './strings';

type Key = keyof typeof s.switches;
const KEYS: Key[] = ['photo', 'chat', 'leaderboard'];

export interface ChildPanelProps {
  child: ChildRow;
  onToggle: (childId: string, key: Key, next: boolean) => void;
  onExport: (childId: string) => void;
  onDelete: (childId: string, confirmWord: string) => void;
}

/** One section per child: consent switches, export, and delete behind a typed confirm. */
export function ChildPanel({ child, onToggle, onExport, onDelete }: ChildPanelProps) {
  const [word, setWord] = useState('');
  return (
    <Card aria-label={child.display_name} className="space-y-4">
      <h2 className="text-xl font-bold">{child.display_name}</h2>
      <div className="divide-y divide-border">
        {KEYS.map((k) => (
          <ConsentSwitch
            key={k}
            label={s.switchNames[k]}
            help={s.switches[k]}
            checked={child.consent[k] === true}
            onChange={(next) => onToggle(child.child_id, k, next)}
          />
        ))}
      </div>
      <div className="flex flex-wrap gap-3">
        <Button variant="secondary" onClick={() => onExport(child.child_id)}>
          {s.exportButton}
        </Button>
        <ConfirmDialog
          title={s.deleteButton}
          body={s.deleteExplain}
          confirmLabel={s.deleteConfirmButton}
          cancelLabel={s.deleteCancel}
          onConfirm={() => onDelete(child.child_id, word)}
          confirmDisabled={word !== 'DELETE'}
          extra={
            <label className="mt-3 block">
              <span className="block font-semibold">{s.deleteTypeLabel}</span>
              <input
                type="text"
                value={word}
                autoComplete="off"
                onChange={(e) => setWord(e.target.value)}
                className="mt-1 min-h-11 w-full rounded-input border border-border bg-surface px-3"
              />
            </label>
          }
          trigger={<Button variant="danger">{s.deleteButton}</Button>}
        />
      </div>
    </Card>
  );
}
