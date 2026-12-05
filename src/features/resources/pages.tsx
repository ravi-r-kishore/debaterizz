// Pages: /resources and /resources/share.
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { ErrorState } from '../shell/States';
import { ResourceLibrary } from './ResourceLibrary';
import { ShareResource } from './ShareResource';
import { filtersFromParams, loadResources, loadResourceTopics, paramsFromFilters, submitResource } from './resources';

export function ResourcesPage() {
  const [params, setParams] = useSearchParams();
  const filters = filtersFromParams(params);
  const list = useQuery({ queryKey: ['resources', filters], queryFn: () => loadResources(filters), retry: false });
  const topics = useQuery({ queryKey: ['resource-topics'], queryFn: loadResourceTopics, retry: false });
  if (list.isError) return <ErrorState onRetry={() => void list.refetch()} />;
  return (
    <ResourceLibrary
      items={list.data?.items ?? []}
      total={list.data?.total ?? 0}
      filters={filters}
      topics={topics.data ?? []}
      onChange={(n) => setParams(paramsFromFilters(n))}
    />
  );
}

export function ShareResourcePage() {
  return <ShareResource onSubmit={submitResource} />;
}
