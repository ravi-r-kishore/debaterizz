// Draws a dossier's Markdown safely: a small subset, and no raw HTML is ever passed through.
import type { ReactNode } from 'react';

/**
 * Safe renderer for dossier Markdown (PRD 5.3). It builds React elements only, never HTML, so
 * pasted tags show as plain text. Supported: ## and ### headings, paragraphs, - and 1. lists,
 * **bold**, *italic*, and [text](https://...) links. Any other link target (javascript:, data:,
 * http:, relative) drops the link and keeps the words. No images, no raw HTML.
 */
const INLINE = /\*\*(.+?)\*\*|\*(.+?)\*|\[([^\]]+)\]\(([^)\s]+)\)/g;

function isHttps(url: string): boolean {
  try {
    return new URL(url).protocol === 'https:' && /^https:\/\//i.test(url);
  } catch {
    return false;
  }
}

function inline(text: string, keyBase: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let n = 0;
  for (const m of text.matchAll(INLINE)) {
    const at = m.index ?? 0;
    if (at > last) out.push(text.slice(last, at));
    const key = `${keyBase}-${n++}`;
    if (m[1] !== undefined) out.push(<strong key={key}>{m[1]}</strong>);
    else if (m[2] !== undefined) out.push(<em key={key}>{m[2]}</em>);
    else if (m[4] !== undefined && isHttps(m[4])) {
      out.push(
        <a key={key} href={m[4]} target="_blank" rel="noopener noreferrer nofollow">
          {m[3]}
        </a>,
      );
    } else out.push(m[3] ?? '');
    last = at + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function DossierMarkdown({ source }: { source: string }) {
  const out: ReactNode[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  let para: string[] = [];
  const flushList = () => {
    if (list) {
      const items = list.items.map((t, i) => <li key={i}>{inline(t, `l${out.length}-${i}`)}</li>);
      out.push(
        list.ordered ? (
          <ol key={out.length} className="list-decimal space-y-1 pl-6">
            {items}
          </ol>
        ) : (
          <ul key={out.length} className="list-disc space-y-1 pl-6">
            {items}
          </ul>
        ),
      );
    }
    list = null;
  };
  const flushPara = () => {
    if (para.length) out.push(<p key={out.length}>{inline(para.join(' '), `p${out.length}`)}</p>);
    para = [];
  };
  for (const raw of source.split('\n')) {
    const t = raw.trim();
    const heading = /^(#{1,3})\s+(.+)$/.exec(t);
    const bullet = /^[-*]\s+(.+)$/.exec(t);
    const numbered = /^\d+[.)]\s+(.+)$/.exec(t);
    if (heading) {
      flushList();
      flushPara();
      // The page supplies the single h1, so headings start at h2.
      const Tag = heading[1]!.length >= 3 ? 'h3' : 'h2';
      out.push(<Tag key={out.length}>{inline(heading[2]!, `h${out.length}`)}</Tag>);
    } else if (bullet || numbered) {
      flushPara();
      const ordered = !bullet;
      if (list && list.ordered !== ordered) flushList();
      list ??= { ordered, items: [] };
      list.items.push((bullet ?? numbered)![1]!);
    } else if (t === '') {
      flushList();
      flushPara();
    } else {
      flushList();
      para.push(t);
    }
  }
  flushList();
  flushPara();
  return <div className="space-y-3">{out}</div>;
}
