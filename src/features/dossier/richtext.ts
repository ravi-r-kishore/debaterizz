/**
 * Converts between the small Markdown subset we store (see DossierMarkdown) and DOM nodes for the
 * visual editor, so students never see Markdown symbols. Text is always set through textContent,
 * never innerHTML, and only https links survive.
 */
const INLINE = /\*\*(.+?)\*\*|\*(.+?)\*|\[([^\]]+)\]\(([^)\s]+)\)/g;

export function isHttpsUrl(url: string): boolean {
  try {
    return new URL(url).protocol === 'https:' && /^https:\/\//i.test(url);
  } catch {
    return false;
  }
}

function appendInline(parent: Node, text: string, doc: Document): void {
  let last = 0;
  for (const m of text.matchAll(INLINE)) {
    const at = m.index ?? 0;
    if (at > last) parent.appendChild(doc.createTextNode(text.slice(last, at)));
    if (m[1] !== undefined) {
      const el = doc.createElement('strong');
      el.textContent = m[1];
      parent.appendChild(el);
    } else if (m[2] !== undefined) {
      const el = doc.createElement('em');
      el.textContent = m[2];
      parent.appendChild(el);
    } else if (m[4] !== undefined && isHttpsUrl(m[4])) {
      const el = doc.createElement('a');
      el.setAttribute('href', m[4]);
      el.textContent = m[3] ?? '';
      parent.appendChild(el);
    } else {
      parent.appendChild(doc.createTextNode(m[3] ?? ''));
    }
    last = at + m[0].length;
  }
  if (last < text.length) parent.appendChild(doc.createTextNode(text.slice(last)));
}

export function mdToDom(md: string, doc: Document = document): DocumentFragment {
  const frag = doc.createDocumentFragment();
  let list: HTMLElement | null = null;
  let listOrdered = false;
  const para: string[] = [];
  const flushPara = () => {
    if (para.length) {
      const p = doc.createElement('p');
      appendInline(p, para.join(' '), doc);
      frag.appendChild(p);
    }
    para.length = 0;
  };
  for (const raw of md.split('\n')) {
    const t = raw.trim();
    const bullet = /^[-*]\s+(.+)$/.exec(t);
    const numbered = /^\d+[.)]\s+(.+)$/.exec(t);
    if (bullet || numbered) {
      flushPara();
      const ordered = !bullet;
      if (!list || listOrdered !== ordered) {
        list = doc.createElement(ordered ? 'ol' : 'ul');
        listOrdered = ordered;
        frag.appendChild(list);
      }
      const li = doc.createElement('li');
      appendInline(li, (bullet ?? numbered)![1]!, doc);
      list.appendChild(li);
    } else if (t === '') {
      list = null;
      flushPara();
    } else {
      list = null;
      para.push(t);
    }
  }
  flushPara();
  return frag;
}

const DROPPED = new Set(['script', 'style', 'img', 'svg', 'iframe', 'object', 'embed']);
const BLOCK = new Set(['p', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote']);

function inlineNode(c: Node): string {
  if (c.nodeType === 3) return (c.textContent ?? '').replace(/\s+/g, ' ');
  if (c.nodeType !== 1) return '';
  const el = c as HTMLElement;
  const tag = el.tagName.toLowerCase();
  if (DROPPED.has(tag)) return '';
  if (tag === 'br') return ' ';
  const inner = inlineChildren(el);
  const trimmed = inner.trim();
  if (tag === 'b' || tag === 'strong') return trimmed ? `**${trimmed}**` : inner;
  if (tag === 'i' || tag === 'em') return trimmed ? `*${trimmed}*` : inner;
  if (tag === 'a') {
    const href = el.getAttribute('href') ?? '';
    return isHttpsUrl(href) && trimmed ? `[${trimmed}](${href})` : inner;
  }
  return inner;
}

function inlineChildren(node: Node): string {
  let out = '';
  node.childNodes.forEach((c) => {
    out += inlineNode(c);
  });
  return out;
}

/** Reads editor content back into Markdown. Anything outside the supported subset becomes plain text. */
export function domToMd(root: Node): string {
  const lines: string[] = [];
  let loose = '';
  const flushLoose = () => {
    if (loose.trim()) lines.push(loose.trim(), '');
    loose = '';
  };
  root.childNodes.forEach((c) => {
    if (c.nodeType === 1) {
      const el = c as HTMLElement;
      const tag = el.tagName.toLowerCase();
      if (DROPPED.has(tag)) return;
      if (tag === 'ul' || tag === 'ol') {
        flushLoose();
        let n = 1;
        el.querySelectorAll(':scope > li').forEach((li) => {
          const text = inlineChildren(li).trim();
          if (text) lines.push(tag === 'ul' ? `- ${text}` : `${n++}. ${text}`);
        });
        lines.push('');
        return;
      }
      if (BLOCK.has(tag)) {
        flushLoose();
        const text = inlineChildren(el).trim();
        if (text) lines.push(text, '');
        return;
      }
    }
    loose += inlineNode(c);
  });
  flushLoose();
  return lines.join('\n').trim();
}
