// Pages: /dossiers/mine and /dossiers/:id/edit.
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { getSupabase } from '../../lib/supabase';
import { ErrorState } from '../shell/States';
import { DossierEditor, type DossierDraft } from './DossierEditor';
import { MyDossiersList } from './MyDossiersList';
import { StartDossier } from './StartDossier';
import { createDraft } from './drafts';
import { loadMotionOptions } from './library';
import { AuthorFeedback } from '../review/AuthorFeedback';
import { loadMyFeedback, undoCouncilEdit } from '../review/extras';
import { SaveNote } from './SaveNote';
import { SubmitPanel } from './SubmitPanel';
import { fromMarkdown, toMarkdown } from './model';
import { listMyDossiers, startNewVersion, submitDossier } from './submit';
import { submitStrings as s } from './submitStrings';
import { useAutosave } from './useAutosave';

async function currentUserId(): Promise<string> {
  const { data } = await getSupabase().auth.getUser();
  if (!data.user) throw new Error('not signed in');
  return data.user.id;
}

export function MyDossiersPage() {
  const nav = useNavigate();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ['my-dossiers'],
    queryFn: async () => listMyDossiers(await currentUserId()),
    retry: false,
  });
  const motions = useQuery({ queryKey: ['dossier-motions'], queryFn: loadMotionOptions, retry: false });
  const [starting, setStarting] = useState(false);
  if (q.isError) return <ErrorState onRetry={() => void q.refetch()} />;
  return (
    <div className="space-y-6">
      <h1>{s.myTitle}</h1>
      <MyDossiersList
        items={q.data ?? []}
        onNewVersion={(id) => {
          void (async () => {
            const draft = await startNewVersion(id, await currentUserId());
            await qc.invalidateQueries({ queryKey: ['my-dossiers'] });
            nav(`/dossiers/${draft.id}/edit`);
          })();
        }}
      />
      {q.data && motions.data ? (
        <StartDossier
          motions={motions.data}
          mine={q.data}
          busy={starting}
          onStart={(motionId) => {
            setStarting(true);
            void (async () => {
              try {
                const draft = await createDraft(motionId, await currentUserId());
                await qc.invalidateQueries({ queryKey: ['my-dossiers'] });
                nav(`/dossiers/${draft.id}/edit`);
              } catch {
                setStarting(false);
              }
            })();
          }}
        />
      ) : null}
    </div>
  );
}

interface Loaded {
  id: string;
  motion: string;
  replaces_id: string | null;
  updated_at: string;
  draft: DossierDraft;
}

async function loadForEdit(id: string): Promise<Loaded | null> {
  const uid = await currentUserId();
  const { data, error } = await getSupabase()
    .from('dossiers')
    .select('id, body_md, side, level, status, author_id, replaces_id, updated_at, motions(text)')
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  const r = data as unknown as {
    id: string;
    body_md: string;
    side: DossierDraft['side'];
    level: DossierDraft['level'];
    status: string;
    author_id: string;
    replaces_id: string | null;
    updated_at: string;
    motions: { text: string } | null;
  } | null;
  if (!r || r.author_id !== uid || r.status !== 'draft') return null;
  const motion = r.motions?.text ?? '';
  return {
    id: r.id,
    motion,
    replaces_id: r.replaces_id,
    updated_at: r.updated_at,
    draft: { motion, side: r.side, level: r.level, sections: fromMarkdown(r.body_md) },
  };
}

export function DossierEditPage() {
  const { id = '' } = useParams();
  const q = useQuery({ queryKey: ['dossier-edit', id], queryFn: () => loadForEdit(id), retry: false });
  if (q.isError) return <ErrorState onRetry={() => void q.refetch()} />;
  if (q.isLoading) return <h1>{s.editTitle}</h1>;
  if (!q.data) {
    return (
      <div className="space-y-4">
        <h1>{s.editTitle}</h1>
        <p>{s.notFound}</p>
      </div>
    );
  }
  return <EditBody loaded={q.data} />;
}

function EditBody({ loaded }: { loaded: Loaded }) {
  const { saver, status } = useAutosave(loaded.id, loaded.updated_at);
  const [draft, setDraft] = useState(loaded.draft);
  const qc = useQueryClient();
  const nav = useNavigate();
  const body = toMarkdown(draft.sections);
  const feedback = useQuery({ queryKey: ['dossier-feedback', loaded.id], queryFn: () => loadMyFeedback(loaded.id), retry: false });

  const change = (next: DossierDraft) => {
    setDraft(next);
    saver.change({ body_md: toMarkdown(next.sections), side: next.side, level: next.level });
  };

  return (
    <div className="space-y-6">
      <h1>{s.editTitle}</h1>
      <p className="font-semibold">{loaded.motion}</p>
      <DossierEditor value={draft} onChange={change} />
      <SaveNote status={status} />
      <AuthorFeedback feedback={feedback.data ?? []} onUndo={() => undoCouncilEdit(loaded.id)} />
      <SubmitPanel
        motion={draft.motion}
        sections={draft.sections}
        body={body}
        isNewVersion={loaded.replaces_id !== null}
        onSubmit={async () => {
          // Save the latest text first so the council reads what the student sees.
          await saver.flush();
          await submitDossier(loaded.id);
          await qc.invalidateQueries({ queryKey: ['my-dossiers'] });
          nav('/dossiers/mine');
        }}
      />
    </div>
  );
}
