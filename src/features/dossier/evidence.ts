// Rules for evidence links: https only, no password in the link, not on a blocked domain. The
// database checks the same rules again; this copy only gives a quick friendly message.
import { isHttpsUrl } from './richtext';

/**
 * Evidence rules (PRD 5.3): https only, not on the blocked list, no user name or password in the
 * address. Nothing here visits a link or fetches a preview; the student types the title.
 * The database enforces the same rules, so this file is only for kind, early messages.
 */
export type EvidenceType = 'news' | 'study' | 'official' | 'other';
export const EVIDENCE_TYPES: readonly EvidenceType[] = ['news', 'study', 'official', 'other'];

export interface EvidenceItem {
  title: string;
  url: string;
  shows: string;
  type: EvidenceType;
}

export type UrlProblem = 'empty' | 'not_https' | 'invalid' | 'blocked';

export function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase().replace(/\.$/, '');
  } catch {
    return null;
  }
}

/** True for the blocked domain itself and for any subdomain of it. */
export function isBlockedHost(host: string, blocked: readonly string[]): boolean {
  const h = host.toLowerCase();
  return blocked.some((d) => h === d || h.endsWith(`.${d}`));
}

export function urlProblem(url: string, blocked: readonly string[]): UrlProblem | null {
  const t = url.trim();
  if (t === '') return 'empty';
  if (!/^https:\/\//i.test(t)) return /^[a-z][a-z0-9+.-]*:/i.test(t) || t.startsWith('//') ? 'not_https' : 'invalid';
  if (!isHttpsUrl(t)) return 'invalid';
  const host = hostOf(t);
  if (!host || !host.includes('.')) return 'invalid';
  if (isBlockedHost(host, blocked)) return 'blocked';
  return null;
}

/** The domain shown on the chip, without "www.". */
export function chipDomain(url: string): string {
  return (hostOf(url) ?? '').replace(/^www\./, '');
}

export const MAX_TITLE = 120;
export const MAX_SHOWS = 200;

const clean = (s: string) => s.replace(/[[\]()*\n\r]/g, ' ').replace(/\s+/g, ' ').trim();

/** One Markdown line per source: "- [Title](https://...) (type): what it shows". */
export function evidenceLine(e: EvidenceItem): string {
  const shows = clean(e.shows).slice(0, MAX_SHOWS);
  return `- [${clean(e.title).slice(0, MAX_TITLE)}](${e.url.trim()}) (${e.type})${shows ? `: ${shows}` : ''}`;
}

export function evidenceToMarkdown(items: readonly EvidenceItem[]): string {
  return items.map(evidenceLine).join('\n');
}

const LINE = /^- \[([^\]]+)\]\((https:\/\/[^)\s]+)\) \((news|study|official|other)\)(?:: (.*))?$/;

/** Reads the list back. Lines that are not in this shape (for example pasted text) are kept in `rest`. */
export function parseEvidence(md: string): { items: EvidenceItem[]; rest: string } {
  const items: EvidenceItem[] = [];
  const rest: string[] = [];
  for (const line of md.split('\n')) {
    const m = LINE.exec(line.trim());
    if (m) items.push({ title: m[1]!, url: m[2]!, type: m[3] as EvidenceType, shows: m[4] ?? '' });
    else if (line.trim() !== '') rest.push(line);
  }
  return { items, rest: rest.join('\n') };
}
