// Pages: /blog, /blog/:id and /blog/write. They load data and hand it to BlogViews.
import { useQuery } from '@tanstack/react-query';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ErrorState } from '../shell/States';
import { BlogList, BlogPostView, WriteBlog } from './BlogViews';
import { loadBlogPage, loadBlogPost, submitBlogPost } from './blog';
import { blogStrings as s } from './strings';

export function BlogPage() {
  const [params] = useSearchParams();
  const page = Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1);
  const q = useQuery({ queryKey: ['blog', page], queryFn: () => loadBlogPage(page), retry: false });
  if (q.isError) return <ErrorState onRetry={() => void q.refetch()} />;
  if (q.isLoading) return <h1>{s.title}</h1>;
  return <BlogList posts={q.data?.posts ?? []} total={q.data?.total ?? 0} page={page} />;
}

export function BlogPostPage() {
  const { id = '' } = useParams();
  const q = useQuery({ queryKey: ['blog-post', id], queryFn: () => loadBlogPost(id), retry: false });
  if (q.isError) return <ErrorState onRetry={() => void q.refetch()} />;
  if (q.isLoading) return <h1>{s.title}</h1>;
  if (!q.data) {
    return (
      <div className="space-y-4">
        <h1>{s.title}</h1>
        <p>{s.notFound}</p>
        <Link to="/blog">{s.backToBlog}</Link>
      </div>
    );
  }
  return <BlogPostView post={q.data} />;
}

export function WriteBlogPage() {
  return <WriteBlog onSubmit={submitBlogPost} />;
}
