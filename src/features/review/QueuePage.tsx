import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ErrorState } from '../shell/States';
import { QueueView } from './QueueView';
import { addComment, escalateItem, fixTypos, loadComments } from './extras';
import { claimItem, loadPreview, loadQueue, nextAfter, releaseItem, undoApproval, UNDO_SECONDS } from './queue';
import { queueStrings as q } from './queueStrings';
import { decideReview, type ReviewDecision, type ReviewItemType } from './review';
import { reviewStrings as rs } from './strings';

// The server decides who may see this; a non-council viewer just gets the error state.
export function QueuePage({ readOnly = false }: { readOnly?: boolean }) {
  const client = useQueryClient();
  const [type, setType] = useState<ReviewItemType | null>(null);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [undoItem, setUndoItem] = useState<string | null>(null);

  const list = useQuery({ queryKey: ['review-queue', type, search], queryFn: () => loadQueue(type, search), retry: false });
  const preview = useQuery({
    queryKey: ['review-preview', selected],
    queryFn: () => loadPreview(selected!),
    enabled: selected !== null,
    retry: false,
  });

  // The undo button disappears when the 2-minute window ends.
  useEffect(() => {
    if (!undoItem) return;
    const t = setTimeout(() => {
      setUndoItem(null);
      setMessage(null);
    }, UNDO_SECONDS * 1000);
    return () => clearTimeout(t);
  }, [undoItem]);

  const comments = useQuery({
    queryKey: ['review-comments', selected],
    queryFn: () => loadComments(selected!),
    enabled: selected !== null,
    retry: false,
  });

  const refresh = () => client.invalidateQueries({ queryKey: ['review-queue'] });

  // These throw on failure so the panel can show its own kind message.
  const extras = {
    comments: comments.data ?? [],
    onComment: async (id: string, section: string, body: string) => {
      await addComment(id, section, body);
      await client.invalidateQueries({ queryKey: ['review-comments', id] });
    },
    onFixTypos: async (id: string, body: string) => {
      await fixTypos(id, body);
      await client.invalidateQueries({ queryKey: ['review-preview', id] });
    },
    onEscalate: async (id: string, note: string) => {
      await escalateItem(id, note);
      setSelected(null);
      await refresh();
    },
  };

  const onClaim = async (id: string) => {
    try {
      await claimItem(id);
      setMessage(null);
    } catch {
      setMessage(q.claimFailed);
    }
    await refresh();
  };

  const onDecide = async (id: string, decision: ReviewDecision, reason: string) => {
    try {
      await decideReview(id, decision, reason);
    } catch {
      setMessage(q.decideFailed);
      await refresh();
      return;
    }
    // Open the next item straight away, so the detail pane is never left blank (UX review).
    setSelected(nextAfter(list.data ?? [], id));
    if (decision === 'approve') {
      setUndoItem(id);
      setMessage(q.approvedToast);
    } else {
      setUndoItem(null);
      setMessage(rs.stateLabels[decision === 'reject' ? 'rejected' : 'changes_requested']);
    }
    await refresh();
  };

  const onUndo = async (id: string) => {
    try {
      await undoApproval(id);
      setMessage(q.undone);
    } catch {
      setMessage(q.undoGone);
    }
    setUndoItem(null);
    await refresh();
  };

  if (list.isError) return <ErrorState onRetry={() => void list.refetch()} />;
  return (
    <QueueView
      rows={list.data ?? []}
      selectedId={selected}
      preview={selected ? (preview.data ?? null) : null}
      type={type}
      search={search}
      message={message}
      readOnly={readOnly}
      undoItem={undoItem}
      extras={extras}
      onFilter={(t, s) => {
        setType(t);
        setSearch(s);
      }}
      onSelect={setSelected}
      onClaim={(id) => void onClaim(id)}
      onRelease={(id) => void releaseItem(id).then(refresh)}
      onDecide={onDecide}
      onUndo={onUndo}
    />
  );
}
