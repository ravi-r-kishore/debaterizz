import { useQuery, useQueryClient } from '@tanstack/react-query';
import { TopicPoll, TopicVote } from './TopicVoting';
import { castPoll, loadPoll, loadVoteInfo, setTopicVote } from './voting';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ErrorState } from '../shell/States';
import { MyMotions } from './MyMotions';
import { ProposeMotion } from './ProposeMotion';
import { Spinner } from '../../components/ui';
import { TopicDetailView } from './TopicDetailView';
import { TopicList } from './TopicList';
import { loadCategories, loadMyMotions, loadTopic, loadTopics, proposeMotion } from './topics';
import { topicStrings as s } from './strings';

/** Filters live in the URL (?q=&cat=&page=) so back, refresh and sharing all work. */
export function TopicsPage() {
  const [params, setParams] = useSearchParams();
  const search = params.get('q') ?? '';
  const category = params.get('cat');
  const page = Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1);

  const list = useQuery({
    queryKey: ['topics', category, search, page],
    queryFn: () => loadTopics(category, search, page),
    retry: false,
  });
  const cats = useQuery({ queryKey: ['topic-categories'], queryFn: loadCategories, retry: false });

  if (list.isError) return <ErrorState onRetry={() => void list.refetch()} />;
  return (
    <TopicList
      loading={list.isLoading}
      topics={list.data?.topics ?? []}
      total={list.data?.total ?? 0}
      page={page}
      category={category}
      search={search}
      categories={cats.data ?? []}
      onChange={(n) => {
        const next = new URLSearchParams();
        if (n.search.trim()) next.set('q', n.search.trim());
        if (n.category) next.set('cat', n.category);
        if (n.page > 1) next.set('page', String(n.page));
        setParams(next);
      }}
    />
  );
}

export function TopicPage() {
  const { id = '' } = useParams();
  const q = useQuery({ queryKey: ['topic', id], queryFn: () => loadTopic(id), retry: false });
  if (q.isError) return <ErrorState onRetry={() => void q.refetch()} />;
  if (q.isLoading) return <h1>{s.listTitle}</h1>;
  if (!q.data) {
    return (
      <div className="space-y-4">
        <h1>{s.listTitle}</h1>
        <p>{s.notFound}</p>
        <Link to="/topics">{s.backToTopics}</Link>
      </div>
    );
  }
  return (
    <TopicDetailView topic={q.data}>
      <TopicEngagement id={id} />
    </TopicDetailView>
  );
}

/** Vote and poll widgets. They only appear for students: the server refuses everyone else, so a failed load hides them. */
function TopicEngagement({ id }: { id: string }) {
  const qc = useQueryClient();
  const vote = useQuery({ queryKey: ['topic-vote', id], queryFn: () => loadVoteInfo(id), retry: false });
  const poll = useQuery({ queryKey: ['topic-poll', id], queryFn: () => loadPoll(id), retry: false });
  return (
    <>
      {vote.data ? (
        <TopicVote
          info={vote.data}
          onChange={async (on) => {
            await setTopicVote(id, on);
            await qc.invalidateQueries({ queryKey: ['topic-vote', id] });
          }}
        />
      ) : null}
      {poll.data ? (
        <TopicPoll
          poll={poll.data}
          onVote={async (phase, side) => {
            await castPoll(id, phase, side);
            await qc.invalidateQueries({ queryKey: ['topic-poll', id] });
          }}
        />
      ) : null}
    </>
  );
}

export function ProposeMotionPage() {
  return <ProposeMotion onSubmit={proposeMotion} />;
}

export function MyMotionsPage() {
  const q = useQuery({ queryKey: ['my-motions'], queryFn: loadMyMotions, retry: false });
  if (q.isError) return <ErrorState onRetry={() => void q.refetch()} />;
  if (q.isLoading) return <Spinner label={s.loading} />;
  return <MyMotions items={q.data ?? []} />;
}
