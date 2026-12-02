/**
 * Converts between the small Markdown subset we store (see DossierMarkdown) and DOM nodes for the
 * visual editor, so students never see Markdown symbols. Text is always set through textContent,
 * never innerHTML, and only https links survive (and never one that fails `allowUrl`).
 * Pasted headings become "###" so they can never be mistaken for the section titles ("##").
 */
const INLINE = /\*\*(.+?)\*\*|\*(.+?)\*|\[([^\]]+)\]\(([^)\s]+)\)/g;

/** https only, no user name or password in the address. */
export function isHttpsUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && /^https:\/\//i.test(url) && u.username === '' && u.password === '' && !url.includes('@');
  } catch {
    return false;
  }
}

export interface ConvertOptions {
  /** Extra rule for links, for example "not on the blocked list". A link that fails keeps its words only. */
  allowUrl?: (url: string) => boolean;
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
    const heading = /^#{1,6}\s+(.+)$/.exec(t);
    const bullet = /^[-*]\s+(.+)$/.exec(t);
    const numbered = /^\d+[.)]\s+(.+)$/.exec(t);
    if (heading) {
      list = null;
      flushPara();
      const h = doc.createElement('h3');
      appendInline(h, heading[1]!, doc);
      frag.appendChild(h);
    } else if (bullet || numbered) {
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

const DROPPED = new Set(['script', 'style', 'img', 'svg', 'iframe', 'object', 'embed', 'picture', 'video', 'audio', 'canvas', 'head', 'title', 'meta', 'link', 'xml']);
const HEADING = /^h[1-6]$/;
const BLOCK = new Set(['p', 'div', 'blockquote', 'section', 'article', 'table', 'tr']);

function styleOf(el: HTMLElement): string {
  return (el.getAttribute('style') ?? '').toLowerCase().replace(/\s+/g, '');
}
function isBold(el: HTMLElement, tag: string): boolean {
  const st = styleOf(el);
  const w = /font-weight:(\w+)/.exec(st)?.[1];
  if (w) return w === 'bold' || w === 'bolder' || Number(w) >= 600;
  return tag === 'b' || tag === 'strong';
}
function isItalic(el: HTMLElement, tag: string): boolean {
  const st = styleOf(el);
  const s = /font-style:(\w+)/.exec(st)?.[1];
  if (s) return s === 'italic' || s === 'oblique';
  return tag === 'i' || tag === 'em';
}

/** Word marks list bullets as a span "mso-list:Ignore"; they are not part of the text. */
function isListMarker(el: HTMLElement): boolean {
  return styleOf(el).includes('mso-list:ignore');
}

function wrap(inner: string, mark: string): string {
  const t = inner.trim();
  if (!t) return inner;
  const lead = inner.slice(0, inner.length - inner.trimStart().length);
  const trail = inner.slice(inner.trimEnd().length);
  return `${lead}${mark}${t}${mark}${trail}`;
}

function inlineNode(c: Node, o: ConvertOptions): string {
  if (c.nodeType === 3) return (c.textContent ?? '').replace(/\s+/g, ' ');
  if (c.nodeType !== 1) return '';
  const el = c as HTMLElement;
  const tag = el.tagName.toLowerCase();
  if (DROPPED.has(tag) || tag.includes(':')) return '';
  if (tag === 'br') return ' ';
  if (isListMarker(el)) return '';
  let out = inlineChildren(el, o);
  if (tag === 'a') {
    const href = (el.getAttribute('href') ?? '').trim();
    const ok = isHttpsUrl(href) && (o.allowUrl?.(href) ?? true);
    return ok && out.trim() ? `[${out.trim()}](${href})` : out;
  }
  if (isItalic(el, tag)) out = wrap(out, '*');
  if (isBold(el, tag)) out = wrap(out, '**');
  return out;
}

function inlineChildren(node: Node, o: ConvertOptions): string {
  let out = '';
  node.childNodes.forEach((c) => {
    out += inlineNode(c, o);
  });
  return out;
}

function isWordListPara(el: HTMLElement): boolean {
  return /\bMsoList/i.test(el.getAttribute('class') ?? '') || styleOf(el).includes('mso-list:l');
}

/** Reads editor or pasted content back into Markdown. Anything outside the supported subset becomes plain text. */
export function domToMd(root: Node, o: ConvertOptions = {}): string {
  const lines: string[] = [];
  let loose = '';
  let wordList: 'ul' | 'ol' | null = null;
  let wordN = 0;
  const flushLoose = () => {
    if (loose.trim()) lines.push(loose.trim(), '');
    loose = '';
  };
  const endWordList = () => {
    if (wordList) lines.push('');
    wordList = null;
  };
  const walk = (parent: Node) => {
    parent.childNodes.forEach((c) => {
      if (c.nodeType === 1) {
        const el = c as HTMLElement;
        const tag = el.tagName.toLowerCase();
        if (DROPPED.has(tag) || tag.includes(':')) return;
        if (tag === 'ul' || tag === 'ol') {
          flushLoose();
          endWordList();
          let n = 1;
          el.querySelectorAll(':scope > li').forEach((li) => {
            const text = inlineChildren(li, o).trim();
            if (text) lines.push(tag === 'ul' ? `- ${text}` : `${n++}. ${text}`);
          });
          lines.push('');
          return;
        }
        if (tag === 'p' && isWordListPara(el)) {
          flushLoose();
          const marker = Array.from(el.querySelectorAll('span')).find(isListMarker)?.textContent ?? '';
          const ordered = /^\s*\w+[.)]/.test(marker) && /\d/.test(marker);
          const kind = ordered ? 'ol' : 'ul';
          if (wordList !== kind) {
            endWordList();
            wordList = kind;
            wordN = 1;
          }
          const text = inlineChildren(el, o).trim();
          if (text) lines.push(kind === 'ul' ? `- ${text}` : `${wordN++}. ${text}`);
          return;
        }
        endWordList();
        if (HEADING.test(tag)) {
          flushLoose();
          const text = inlineChildren(el, o).replace(/\*+/g, '').trim();
          if (text) lines.push(`### ${text}`, '');
          return;
        }
        if (BLOCK.has(tag)) {
          flushLoose();
          // A block that holds other blocks (Google Docs wraps everything in one) is walked, not flattened.
          if (el.querySelector('p, ul, ol, h1, h2, h3, h4, h5, h6, div')) {
            walk(el);
            flushLoose();
            return;
          }
          const text = inlineChildren(el, o).trim();
          if (text) lines.push(text, '');
          return;
        }
        // Inline wrapper holding blocks: Google Docs puts a <b style="font-weight:normal"> around the lot.
        if (el.querySelector('p, ul, ol, h1, h2, h3, h4, h5, h6, div')) {
          flushLoose();
          walk(el);
          flushLoose();
          return;
        }
      }
      loose += inlineNode(c, o);
    });
  };
  walk(root);
  flushLoose();
  return lines.join('\n').replace(/[ \t]{2,}/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
}
