// The shape of a dossier: its sections and limits, and how sections become one Markdown body and back.
import { getSupabase } from '../../lib/supabase';

export const MAX_WORDS = 4000;
export const MAX_LINKS = 20;
export const MAX_CHARS = 40000; // same as the database check

export const SECTIONS = [
  { key: 'motion', title: 'Motion and side' },
  { key: 'definitions', title: 'Definitions' },
  { key: 'case_for', title: 'Case for' },
  { key: 'case_against', title: 'Case against' },
  { key: 'evidence', title: 'Evidence' },
  { key: 'pois', title: 'Likely POIs' },
  { key: 'weighing', title: 'Weighing' },
] as const;
export type SectionKey = (typeof SECTIONS)[number]['key'];
export type DossierSections = Record<SectionKey, string>;

export const emptyDossier = (): DossierSections => ({
  motion: '',
  definitions: '',
  case_for: '',
  case_against: '',
  evidence: '',
  pois: '',
  weighing: '',
});

/** A dossier is stored as one Markdown body: "## Title" then the section text. */
export function toMarkdown(d: DossierSections): string {
  return SECTIONS.filter((s) => d[s.key].trim() !== '')
    .map((s) => `## ${s.title}\n\n${d[s.key].trim()}`)
    .join('\n\n');
}

/** Splits a body back into sections by its known "##" headings. Other headings stay in the text. */
export function fromMarkdown(md: string): DossierSections {
  const out = emptyDossier();
  let current: SectionKey | null = null;
  const lines: string[] = [];
  const flush = () => {
    if (current) out[current] = lines.join('\n').trim();
    lines.length = 0;
  };
  for (const line of md.split('\n')) {
    const m = /^##\s+(.+?)\s*$/.exec(line);
    const hit = m ? SECTIONS.find((s) => s.title.toLowerCase() === m[1]!.toLowerCase()) : undefined;
    if (hit) {
      flush();
      current = hit.key;
    } else if (current) {
      lines.push(line);
    }
  }
  flush();
  return out;
}

export function countWords(text: string): number {
  const t = text.trim();
  return t === '' ? 0 : t.split(/\s+/).length;
}

export function countLinks(text: string): number {
  return (text.match(/\]\(/g) ?? []).length;
}

export type BodyProblem = 'too_many_words' | 'too_many_links' | 'bad_link' | 'too_long';

/** Same rules as the database, so the editor can say so before saving. */
export function bodyProblems(md: string): BodyProblem[] {
  const out: BodyProblem[] = [];
  if (countWords(md) > MAX_WORDS) out.push('too_many_words');
  if (md.length > MAX_CHARS) out.push('too_long');
  if (countLinks(md) > MAX_LINKS) out.push('too_many_links');
  if (/\]\((?!https:\/\/)/.test(md)) out.push('bad_link');
  return out;
}

/** Mentor or council only; the database refuses anyone else, and the author's own dossier. */
export async function setFacultyVerified(dossierId: string, on: boolean): Promise<void> {
  const { error } = await getSupabase().rpc('set_faculty_verified', { p_dossier: dossierId, p_on: on });
  if (error) throw error;
}
