// Page: /me/feedback. Scores appear only after a debate's result is published.
import { useQuery } from '@tanstack/react-query';
import { getSupabase } from '../../lib/supabase';
import { Feedback, type FeedbackItem } from './Feedback';
import { feedbackStrings } from './strings';

type Row = {
  debate_id: string;
  style: number;
  content: number;
  strategy: number;
  feedback: string | null;
  debates: { motions: { text: string } | null } | null;
};

/** Row-level security returns only the signed-in speaker's own published scores. */
async function loadFeedback(): Promise<FeedbackItem[]> {
  const supabase = getSupabase();
  const { data: auth } = await supabase.auth.getUser();
  const me = auth.user?.id;
  if (!me) return [];
  const { data, error } = await supabase
    .from('scores')
    .select('debate_id, style, content, strategy, feedback, debates(motions(text))')
    .eq('speaker_id', me);
  if (error) throw error;
  return (data as unknown as Row[]).map((r) => ({
    debateId: r.debate_id,
    motion: r.debates?.motions?.text ?? null,
    style: r.style,
    content: r.content,
    strategy: r.strategy,
    feedback: r.feedback,
  }));
}

export function FeedbackPage() {
  const q = useQuery({ queryKey: ['my-feedback'], queryFn: loadFeedback, retry: false });
  if (q.isError) {
    return (
      <div>
        <p role="alert">{feedbackStrings.loadError}</p>
      </div>
    );
  }
  return <Feedback items={q.data ?? []} />;
}
