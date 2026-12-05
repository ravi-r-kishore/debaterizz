// A tiny Markdown reader for our own legal pages. Never passes HTML through.
import type { ReactNode } from 'react';

/** A stable anchor id for a heading: lower case words joined by hyphens. */
export function headingId(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** The ## headings of a Markdown source, for a table of contents. */
export function headingsOf(source: string): { id: string; text: string }[] {
  return source
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.startsWith('## '))
    .map((l) => ({ id: headingId(l.slice(3)), text: l.slice(3) }));
}

/** Tiny Markdown subset for our own legal files: ##, - lists, paragraphs. No HTML is ever passed through. */
export function Markdown({ source }: { source: string }) {
  const out: ReactNode[] = [];
  let list: string[] = [];
  let para: string[] = [];
  const flushList = () => {
    if (list.length) {
      out.push(
        <ul key={out.length} className="list-disc space-y-1 pl-6">
          {list.map((t, i) => (
            <li key={i}>{t}</li>
          ))}
        </ul>,
      );
    }
    list = [];
  };
  const flushPara = () => {
    if (para.length) out.push(<p key={out.length}>{para.join(' ')}</p>);
    para = [];
  };
  for (const line of source.split('\n')) {
    const t = line.trim();
    if (t.startsWith('## ')) {
      flushList();
      flushPara();
      out.push(
        <h2 key={out.length} id={headingId(t.slice(3))} className="mt-6 scroll-mt-20">
          {t.slice(3)}
        </h2>,
      );
    } else if (t.startsWith('# ')) {
      continue; // the page supplies the single h1
    } else if (t.startsWith('- ')) {
      flushPara();
      list.push(t.slice(2));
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
