// View: draft, compare and publish legal text. The adult who drafts cannot publish; the other one does.
import { useState } from 'react';
import { Button, Card } from '../../components/ui';
import type { DiffRow, LegalKind, VersionRow } from './api';
import { legalStrings as s } from './strings';

export interface LegalActions {
  kind: LegalKind;
  versions: VersionRow[];
  /** Text to start from: the draft if there is one, otherwise the latest published text. */
  initialBody: string;
  diff: DiffRow[];
  onKind: (k: LegalKind) => void;
  onSave: (body: string, material: boolean) => Promise<boolean>;
  onDiscard: () => Promise<boolean>;
  onPublish: () => Promise<boolean>;
}

export function LegalEditor(a: LegalActions) {
  const draft = a.versions.find((v) => v.status === 'draft');
  const [body, setBody] = useState(a.initialBody);
  const [material, setMaterial] = useState(draft?.material ?? false);
  const [msg, setMsg] = useState<{ kind: 'alert' | 'status'; text: string } | null>(null);
  const finish = (ok: boolean) => setMsg(ok ? { kind: 'status', text: s.done } : { kind: 'alert', text: s.failed });

  return (
    <div className="space-y-6">
      <h1>{s.title}</h1>
      <p className="text-muted">{s.intro}</p>
      <p role="note">{s.draftNotice}</p>
      {msg ? <p role={msg.kind}>{msg.text}</p> : null}
      <label className="block">
        <span className="block">{s.kindLabel}</span>
        <select value={a.kind} onChange={(e) => a.onKind(e.target.value as LegalKind)}>
          {(Object.keys(s.kinds) as LegalKind[]).map((k) => (
            <option key={k} value={k}>
              {s.kinds[k]}
            </option>
          ))}
        </select>
      </label>
      <Card className="space-y-2">
        <h2>{s.versionsTitle}</h2>
        {a.versions.length === 0 ? <p className="text-muted">{s.noVersions}</p> : null}
        <ul>
          {a.versions.map((v) => (
            <li key={v.version}>{s.versionLine(v.version, v.status, v.material)}</li>
          ))}
        </ul>
      </Card>
      <Card className="space-y-3">
        <label className="block">
          <span className="block">{s.bodyLabel}</span>
          <textarea rows={14} maxLength={60000} value={body} onChange={(e) => setBody(e.target.value)} />
        </label>
        {a.kind === 'parent_consent' ? (
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={material} onChange={(e) => setMaterial(e.target.checked)} />
            <span>{s.materialLabel}</span>
          </label>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Button
            onClick={() => {
              if (!body.trim()) return setMsg({ kind: 'alert', text: s.needText });
              void a.onSave(body, material && a.kind === 'parent_consent').then(finish);
            }}
          >
            {s.saveDraft}
          </Button>
          {draft ? (
            <>
              <Button variant="secondary" onClick={() => void a.onDiscard().then(finish)}>
                {s.discard}
              </Button>
              <Button disabled={draft.mine} onClick={() => void a.onPublish().then(finish)}>
                {s.publish}
              </Button>
            </>
          ) : null}
        </div>
        {draft?.mine ? <p className="text-muted">{s.waitForOther}</p> : null}
      </Card>
      {a.diff.length > 0 ? (
        <Card className="space-y-2">
          <h2>{s.diffTitle}</h2>
          <ul className="space-y-1">
            {a.diff
              .filter((d) => d.change !== 'same')
              .map((d) => (
                <li key={`${d.change}-${d.line_no}-${d.line}`} className="whitespace-pre-wrap">
                  {s.diffLine(d.change, d.line_no, d.line)}
                </li>
              ))}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}
