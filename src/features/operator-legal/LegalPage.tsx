// Page: /operator/legal.
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getSupabase } from '../../lib/supabase';
import { discardDraft, getDiff, getDocument, listVersions, publishDraft, saveDraft, type LegalKind } from './api';
import { LegalEditor } from './LegalEditor';

async function load(kind: LegalKind) {
  const c = getSupabase();
  const versions = await listVersions(c, kind);
  const draft = versions.find((v) => v.status === 'draft');
  const published = versions.find((v) => v.status === 'published');
  const from = draft ?? published;
  const initialBody = from ? ((await getDocument(c, kind, from.version)) ?? '') : '';
  const diff = draft && published ? await getDiff(c, kind, published.version, draft.version) : [];
  return { versions, initialBody, diff };
}

export function LegalPage() {
  const [kind, setKind] = useState<LegalKind>('privacy');
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['op-legal', kind], queryFn: () => load(kind) });
  const then = async (p: Promise<boolean>) => {
    const ok = await p;
    await qc.invalidateQueries({ queryKey: ['op-legal'] });
    return ok;
  };
  if (!q.data) return null;
  const key = `${kind}-${q.data.versions.map((v) => `${v.version}${v.status}`).join('.')}`;
  return (
    <LegalEditor
      key={key}
      kind={kind}
      versions={q.data.versions}
      initialBody={q.data.initialBody}
      diff={q.data.diff}
      onKind={setKind}
      onSave={(b, m) => then(saveDraft(getSupabase(), kind, b, m))}
      onDiscard={() => then(discardDraft(getSupabase(), kind))}
      onPublish={() => then(publishDraft(getSupabase(), kind))}
    />
  );
}
