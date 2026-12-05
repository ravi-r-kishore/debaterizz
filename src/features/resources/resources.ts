// Data side of the resource library: filters in the URL, paging, and sharing a resource.
import { getSupabase } from '../../lib/supabase';
import { submitForReview } from '../review/review';

export const RESOURCE_PAGE_SIZE = 12;
export const FORMATS = ['guide', 'dossier', 'template'] as const;
export const LEVELS = ['junior', 'senior'] as const;
export const SORTS = ['title', 'format', 'level', 'topic', 'newest'] as const;

export type Format = (typeof FORMATS)[number];
export type Level = (typeof LEVELS)[number];
export type Sort = (typeof SORTS)[number];

export interface ResourceFilters {
  format: Format | null;
  level: Level | null;
  topic: string | null;
  sort: Sort;
  dir: 'asc' | 'desc';
  page: number;
}

export const defaultFilters: ResourceFilters = { format: null, level: null, topic: null, sort: 'title', dir: 'asc', page: 1 };

const pick = <T extends string>(v: string | null, ok: readonly T[]): T | null => (ok.includes(v as T) ? (v as T) : null);

/** Filters live in the URL so back, refresh and sharing work. Unknown values are ignored. */
export function filtersFromParams(p: URLSearchParams): ResourceFilters {
  const topic = p.get('topic')?.trim().slice(0, 60);
  return {
    format: pick(p.get('format'), FORMATS),
    level: pick(p.get('level'), LEVELS),
    topic: topic ? topic : null,
    sort: pick(p.get('sort'), SORTS) ?? 'title',
    dir: p.get('dir') === 'desc' ? 'desc' : 'asc',
    page: Math.max(1, Number.parseInt(p.get('page') ?? '1', 10) || 1),
  };
}

export function paramsFromFilters(f: ResourceFilters): URLSearchParams {
  const p = new URLSearchParams();
  if (f.format) p.set('format', f.format);
  if (f.level) p.set('level', f.level);
  if (f.topic) p.set('topic', f.topic);
  if (f.sort !== 'title') p.set('sort', f.sort);
  if (f.dir === 'desc') p.set('dir', 'desc');
  if (f.page > 1) p.set('page', String(f.page));
  return p;
}

export interface ResourceRow {
  id: string;
  title: string;
  url: string;
  format: Format;
  level: Level | null;
  topic: string | null;
  description: string | null;
}

export async function loadResources(f: ResourceFilters): Promise<{ items: ResourceRow[]; total: number }> {
  const { data, error } = await getSupabase().rpc('list_resources', {
    p_format: f.format,
    p_level: f.level,
    p_topic: f.topic,
    p_sort: f.sort,
    p_dir: f.dir,
    p_page: f.page,
  });
  if (error) throw error;
  const rows = (data ?? []) as (ResourceRow & { total: number })[];
  const items = rows.map((r) => ({
    id: r.id,
    title: r.title,
    url: r.url,
    format: r.format,
    level: r.level,
    topic: r.topic,
    description: r.description,
  }));
  return { items, total: rows.length ? Number(rows[0]!.total) : 0 };
}

export async function loadResourceTopics(): Promise<string[]> {
  const { data, error } = await getSupabase().rpc('list_resource_topics');
  if (error) throw error;
  return (data ?? []) as string[];
}

export interface ResourceInput {
  title: string;
  url: string;
  format: Format;
  level: Level;
  topic: string;
  description: string;
}

export type ResourceProblem = 'title' | 'url' | 'topic' | 'description';

/** Same rules as the database, so the form can say so first. Blocked domains are checked there. */
export function resourceProblems(i: ResourceInput): Partial<Record<ResourceProblem, true>> {
  const out: Partial<Record<ResourceProblem, true>> = {};
  if (i.title.trim() === '' || i.title.trim().length > 120) out.title = true;
  if (!/^https:\/\/[^/?#\s@]+(\/|\?|#|$)/.test(i.url.trim()) || /\s/.test(i.url.trim()) || i.url.trim().length > 500) out.url = true;
  if (i.topic.trim().length > 60) out.topic = true;
  if (i.description.trim().length > 200) out.description = true;
  return out;
}

/** Saves the resource as the signed-in person's draft, then sends it into the review queue. */
export async function submitResource(i: ResourceInput): Promise<void> {
  const sb = getSupabase();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) throw new Error('not signed in');
  const { data, error } = await sb
    .from('resources')
    .insert({
      title: i.title.trim(),
      url: i.url.trim(),
      format: i.format,
      level: i.level,
      topic: i.topic.trim() || null,
      description: i.description.trim() || null,
      submitted_by: auth.user.id,
    })
    .select('id')
    .single();
  if (error) throw error;
  await submitForReview('resource', data.id as string);
}
