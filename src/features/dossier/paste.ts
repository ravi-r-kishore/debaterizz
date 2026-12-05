// Turns pasted HTML into clean Markdown and guesses which section each part belongs to.
import { isBlockedHost, hostOf } from './evidence';
import { domToMd } from './richtext';
import type { SectionKey } from './model';

/**
 * Paste rules (PRD 5.3). Pasting from Google Docs or Word keeps headings, lists, bold, italic and
 * https links; everything else is dropped, including images (we say so in one line). The result is
 * plain text in our Markdown subset, so a pasted script or odd formatting does nothing.
 */
export interface CleanPaste {
  md: string;
  imagesRemoved: boolean;
}

export function cleanPastedHtml(html: string, blocked: readonly string[] = []): CleanPaste {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const imagesRemoved = doc.querySelector('img, picture, svg, object, embed, canvas, video') !== null;
  const md = domToMd(doc.body, {
    allowUrl: (u) => {
      const h = hostOf(u);
      return h !== null && !isBlockedHost(h, blocked);
    },
  });
  return { md, imagesRemoved };
}

export interface Chunk {
  heading: string | null;
  /** The section it looks like it belongs to, or null when the student must choose. */
  key: SectionKey | null;
  md: string;
}

const RULES: ReadonlyArray<[SectionKey, RegExp]> = [
  ['case_against', /\b(case against|arguments? against|opposition|against the motion|rebuttals?)\b/i],
  ['case_for', /\b(case for|arguments? for|proposition|for the motion)\b/i],
  ['definitions', /\bdefin/i],
  ['evidence', /\b(evidence|sources?|references?|bibliography)\b/i],
  ['pois', /\b(pois?|points? of information|questions?)\b/i],
  ['weighing', /\b(weigh|conclusion|why .* matters?|impacts?)\b/i],
  ['motion', /^\s*(the )?motion\b/i],
];

export function sectionForHeading(heading: string): SectionKey | null {
  for (const [key, re] of RULES) if (re.test(heading)) return key;
  return null;
}

/** Splits a cleaned document at its headings. The student checks every chunk before it is added. */
export function splitByHeadings(md: string): Chunk[] {
  const chunks: Chunk[] = [];
  let cur: { heading: string | null; lines: string[] } = { heading: null, lines: [] };
  const push = () => {
    const body = cur.lines.join('\n').trim();
    if (body !== '' || cur.heading) {
      chunks.push({
        heading: cur.heading,
        key: cur.heading ? sectionForHeading(cur.heading) : null,
        md: body,
      });
    }
  };
  for (const line of md.split('\n')) {
    const m = /^#{1,6}\s+(.+)$/.exec(line.trim());
    if (m) {
      push();
      cur = { heading: m[1]!.trim(), lines: [] };
    } else cur.lines.push(line);
  }
  push();
  return chunks.filter((c) => c.md !== '');
}
