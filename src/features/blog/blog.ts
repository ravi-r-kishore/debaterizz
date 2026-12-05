// Data and limits for the blog. Visitors read approved posts through server functions that return no
// author; writing a post sends it to the review queue.
import { getSupabase } from '../../lib/supabase';
import { submitForReview } from '../review/review';

export const BLOG_PAGE_SIZE = 10;
export const TITLE_MAX = 120;
export const BODY_MAX = 20000;
export const SITE_NAME = 'DebateRizz';

export interface BlogSummary {
  id: string;
  title: string;
  excerpt: string;
  publishedAt: string | null;
}
export interface BlogPage {
  posts: BlogSummary[];
  total: number;
}
export interface BlogPost {
  id: string;
  title: string;
  body: string;
  publishedAt: string | null;
}

export function blogTotalPages(total: number): number {
  return Math.max(1, Math.ceil(total / BLOG_PAGE_SIZE));
}

/** Plain-text teaser from the first part of a post: Markdown marks removed, cut at a word. */
export function plainExcerpt(md: string, max = 160): string {
  const text = md
    .replace(/^#+\s*/gm, '')
    .replace(/^-\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), 1))}…`;
}

export async function loadBlogPage(page: number): Promise<BlogPage> {
  const { data, error } = await getSupabase().rpc('list_blog_posts', { p_page: page });
  if (error) throw error;
  const rows = (data ?? []) as { id: string; title: string; excerpt: string; published_at: string | null; total: number }[];
  return {
    posts: rows.map((r) => ({
      id: r.id,
      title: r.title,
      excerpt: plainExcerpt(r.excerpt),
      publishedAt: r.published_at,
    })),
    total: rows.length ? Number(rows[0]!.total) : 0,
  };
}

export async function loadBlogPost(id: string): Promise<BlogPost | null> {
  const { data, error } = await getSupabase().rpc('get_blog_post', { p_id: id });
  if (error) throw error;
  const r = ((data ?? []) as { id: string; title: string; body_md: string; published_at: string | null }[])[0];
  return r ? { id: r.id, title: r.title, body: r.body_md, publishedAt: r.published_at } : null;
}

export function blogProblems(title: string, body: string) {
  return {
    title: title.trim().length < 1 || title.trim().length > TITLE_MAX,
    body: body.trim().length < 1 || body.length > BODY_MAX,
  };
}

/** Saves a draft in the author's name (taken from the session), then sends it to the review queue. */
export async function submitBlogPost(input: { title: string; body: string }): Promise<void> {
  const sb = getSupabase();
  const { data: auth } = await sb.auth.getUser();
  const uid = auth.user?.id;
  if (!uid) throw new Error('not signed in');
  const { data, error } = await sb
    .from('blog_posts')
    .insert({ title: input.title.trim(), body_md: input.body, author_id: uid })
    .select('id')
    .single();
  if (error) throw error;
  await submitForReview('blog_post', data.id as string);
}

/** Search-engine data for one post. The publisher is the site; no person is named. */
export function blogJsonLd(post: BlogPost, origin: string): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description: plainExcerpt(post.body),
    datePublished: post.publishedAt ?? undefined,
    mainEntityOfPage: `${origin}/blog/${post.id}`,
    publisher: { '@type': 'Organization', name: SITE_NAME },
  };
}
