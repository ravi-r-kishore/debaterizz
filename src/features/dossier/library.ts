import { getSupabase } from '../../lib/supabase';

export const LIBRARY_PAGE_SIZE = 12;

export interface LibraryFilters {
  motion: string | null;
  level: 'junior' | 'senior' | null;
  side: 'proposition' | 'opposition' | null;
  verified: boolean;
  page: number;
}

/** Filters live in the URL so back, refresh and sharing all work. Unknown values are ignored. */
export function filtersFromParams(p: URLSearchParams): LibraryFilters {
  const level = p.get('level');
  const side = p.get('side');
  const motion = p.get('motion');
  return {
    motion: motion && /^[0-9a-f-]{36}$/i.test(motion) ? motion : null,
    level: level === 'junior' || level === 'senior' ? level : null,
    side: side === 'proposition' || side === 'opposition' ? side : null,
    verified: p.get('verified') === '1',
    page: Math.max(1, Number.parseInt(p.get('page') ?? '1', 10) || 1),
  };
}

export function paramsFromFilters(f: LibraryFilters): URLSearchParams {
  const p = new URLSearchParams();
  if (f.motion) p.set('motion', f.motion);
  if (f.level) p.set('level', f.level);
  if (f.side) p.set('side', f.side);
  if (f.verified) p.set('verified', '1');
  if (f.page > 1) p.set('page', String(f.page));
  return p;
}

export interface LibraryItem {
  id: string;
  motion: string;
  level: 'junior' | 'senior';
  side: 'proposition' | 'opposition' | 'both';
  verified: boolean;
  updated_at: string;
}

type Row = {
  id: string;
  level: LibraryItem['level'];
  side: LibraryItem['side'];
  faculty_verified_by: string | null;
  updated_at: string;
  motions: { text: string } | null;
};

/** Approved dossiers only: the database policy hides everything else from other students. */
export async function loadLibrary(f: LibraryFilters): Promise<{ items: LibraryItem[]; total: number }> {
  let q = getSupabase()
    .from('dossiers')
    .select('id, level, side, faculty_verified_by, updated_at, motions(text)', { count: 'exact' })
    .eq('status', 'approved');
  if (f.motion) q = q.eq('motion_id', f.motion);
  if (f.level) q = q.eq('level', f.level);
  // A dossier written for both sides still matches either side filter.
  if (f.side) q = q.in('side', [f.side, 'both']);
  if (f.verified) q = q.not('faculty_verified_by', 'is', null);
  const from = (f.page - 1) * LIBRARY_PAGE_SIZE;
  const { data, error, count } = await q
    .order('updated_at', { ascending: false })
    .range(from, from + LIBRARY_PAGE_SIZE - 1);
  if (error) throw error;
  const items = ((data ?? []) as unknown as Row[]).map((r) => ({
    id: r.id,
    motion: r.motions?.text ?? '',
    level: r.level,
    side: r.side,
    verified: r.faculty_verified_by !== null,
    updated_at: r.updated_at,
  }));
  return { items, total: count ?? items.length };
}

/** Motions for the filter list: approved ones only, first 200 by name. */
export async function loadMotionOptions(): Promise<{ id: string; text: string }[]> {
  const { data, error } = await getSupabase()
    .from('motions')
    .select('id, text')
    .eq('status', 'approved')
    .order('text')
    .limit(200);
  if (error) throw error;
  return (data ?? []) as { id: string; text: string }[];
}

export async function loadDossierForReading(id: string) {
  const { data, error } = await getSupabase()
    .from('dossiers')
    .select('id, body_md, faculty_verified_by, motions(text)')
    .eq('id', id)
    .eq('status', 'approved')
    .maybeSingle();
  if (error) throw error;
  const r = data as unknown as {
    id: string;
    body_md: string;
    faculty_verified_by: string | null;
    motions: { text: string } | null;
  } | null;
  return r ? { id: r.id, body: r.body_md, motion: r.motions?.text ?? '', verified: r.faculty_verified_by !== null } : null;
}

/** https links in a dossier body, in order, without repeats. */
export function linksIn(md: string): string[] {
  const out: string[] = [];
  for (const m of md.matchAll(/\]\((https:\/\/[^)\s]+)\)/g)) {
    if (!out.includes(m[1]!)) out.push(m[1]!);
  }
  return out;
}

/** "Report a broken link" goes into the same reports table the council already reads. */
export async function reportBrokenLink(dossierId: string, url: string): Promise<void> {
  const sb = getSupabase();
  const { data } = await sb.auth.getUser();
  if (!data.user) throw new Error('not signed in');
  const { error } = await sb.from('reports').insert({
    item_type: 'dossier_link',
    item_id: dossierId,
    reporter_id: data.user.id,
    reason: `Broken link: ${url}`.slice(0, 500),
  });
  if (error) throw error;
}
