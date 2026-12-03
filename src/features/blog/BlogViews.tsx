import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Markdown } from '../public/markdown';
import { ReportButton } from '../reports/ReportButton';
import {
  BODY_MAX,
  TITLE_MAX,
  blogJsonLd,
  blogProblems,
  blogTotalPages,
  plainExcerpt,
  type BlogPost,
  type BlogSummary,
} from './blog';
import { blogStrings as s } from './strings';
import { useSeo } from './useSeo';

const fmt = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })
    : '';

/** Public list. Shows titles, dates and teasers only. There is no author anywhere in the data. */
export function BlogList({
  posts,
  total,
  page,
}: {
  posts: BlogSummary[];
  total: number;
  page: number;
}) {
  useSeo({ title: `${s.title} | DebateRizz`, description: s.metaDescription, path: '/blog' });
  const pages = blogTotalPages(total);
  return (
    <div className="space-y-6">
      <h1>{s.title}</h1>
      {posts.length === 0 ? (
        <p className="text-muted">{s.empty}</p>
      ) : (
        <ul className="space-y-4">
          {posts.map((p) => (
            <li key={p.id} className="rounded-panel border border-border bg-surface p-4">
              <h2>
                <Link to={`/blog/${p.id}`}>{p.title}</Link>
              </h2>
              {p.publishedAt ? <p className="text-muted">{fmt(p.publishedAt)}</p> : null}
              <p>{p.excerpt}</p>
            </li>
          ))}
        </ul>
      )}
      {pages > 1 ? (
        <nav aria-label={s.pageLabel} className="flex items-center gap-3">
          {page > 1 ? <Link to={`/blog?page=${page - 1}`}>{s.previous}</Link> : null}
          <span>{s.pageOf(page, pages)}</span>
          {page < pages ? <Link to={`/blog?page=${page + 1}`}>{s.next}</Link> : null}
        </nav>
      ) : null}
    </div>
  );
}

export function BlogPostView({ post }: { post: BlogPost }) {
  useSeo({
    title: `${post.title} | DebateRizz`,
    description: plainExcerpt(post.body),
    path: `/blog/${post.id}`,
    jsonLd: blogJsonLd(post, window.location.origin),
  });
  return (
    <article className="mx-auto max-w-reading space-y-4 text-lg">
      <nav>
        <Link to="/blog">{s.backToBlog}</Link>
      </nav>
      <h1>{post.title}</h1>
      <p className="text-muted">
        {s.byCouncil}
        {post.publishedAt ? ` · ${fmt(post.publishedAt)}` : ''}
      </p>
      <Markdown source={post.body} />
      <ReportButton type="blog_post" id={post.id} label="Report this post" />
    </article>
  );
}

export function WriteBlog({
  onSubmit,
}: {
  onSubmit: (v: { title: string; body: string }) => Promise<void>;
}) {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [tried, setTried] = useState(false);
  const [state, setState] = useState<'idle' | 'busy' | 'sent' | 'error'>('idle');
  const p = blogProblems(title, body);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (p.title || p.body) return;
    setState('busy');
    try {
      await onSubmit({ title, body });
      setState('sent');
    } catch {
      setState('error');
    }
  };
  if (state === 'sent') return <p role="status">{s.sent}</p>;
  return (
    <form onSubmit={(e) => void submit(e)} className="space-y-4" noValidate>
      <h1>{s.writeTitle}</h1>
      <p>{s.writeIntro}</p>
      <div>
        <label htmlFor="blog-title">{s.titleLabel}</label>
        <input
          id="blog-title"
          value={title}
          maxLength={TITLE_MAX + 20}
          onChange={(e) => setTitle(e.target.value)}
          aria-invalid={tried && p.title}
          aria-describedby={tried && p.title ? 'blog-title-err' : undefined}
        />
        {tried && p.title ? <p id="blog-title-err">{s.titleProblem}</p> : null}
      </div>
      <div>
        <label htmlFor="blog-body">{s.bodyLabel}</label>
        <p id="blog-body-hint" className="text-muted">
          {s.bodyHint}
        </p>
        <textarea
          id="blog-body"
          rows={14}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          aria-invalid={tried && p.body}
          aria-describedby={tried && p.body ? 'blog-body-hint blog-body-err' : 'blog-body-hint'}
        />
        {tried && p.body ? (
          <p id="blog-body-err">
            {s.bodyProblem} ({BODY_MAX})
          </p>
        ) : null}
      </div>
      <button type="submit" disabled={state === 'busy'}>
        {s.send}
      </button>
      {state === 'error' ? <p role="alert">{s.sendError}</p> : null}
    </form>
  );
}
