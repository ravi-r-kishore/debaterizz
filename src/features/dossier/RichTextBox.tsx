// A simple rich-text box that stores Markdown. Cleans pasted text and drops links to blocked domains.
import { useEffect, useRef, useState } from 'react';
import { domToMd, mdToDom } from './richtext';
import { urlProblem, type UrlProblem } from './evidence';
import { editorStrings as s } from './editorStrings';
import { cleanPastedHtml } from './paste';
import { pasteStrings } from './pasteStrings';

export interface RichTextBoxProps {
  id: string;
  label: string;
  describedBy?: string;
  /** Markdown the box starts with. Later changes to this prop are not pushed in (the box owns the text). */
  initial: string;
  onChange: (markdown: string) => void;
  /** Blocked website names; pasted links to them lose the link and keep the words. */
  blocked?: readonly string[];
}

type Cmd = 'bold' | 'italic' | 'insertUnorderedList' | 'insertOrderedList';

/**
 * Visual text box with a small toolbar: bold, italic, bullet list, numbered list, link. The student
 * never sees Markdown; the value goes out as Markdown. Pasted content is rebuilt from the text and the
 * few supported tags only (see richtext.ts), so nothing else can get in.
 */
export function RichTextBox({ id, label, describedBy, initial, onChange, blocked = [] }: RichTextBoxProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [imagesRemoved, setImagesRemoved] = useState(false);
  const saved = useRef<Range | null>(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const [url, setUrl] = useState('https://');
  const [urlBad, setUrlBad] = useState<UrlProblem | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (el) el.replaceChildren(mdToDom(initial, el.ownerDocument));
    // Load once; the box owns its text after that.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const emit = () => {
    if (ref.current) onChange(domToMd(ref.current));
  };

  function run(cmd: Cmd) {
    ref.current?.focus();
    document.execCommand(cmd);
    emit();
  }

  function openLink() {
    const sel = window.getSelection();
    saved.current = sel && sel.rangeCount ? sel.getRangeAt(0).cloneRange() : null;
    setUrl('https://');
    setUrlBad(null);
    setLinkOpen(true);
  }

  function applyLink() {
    const problem = urlProblem(url, blocked);
    if (problem) {
      setUrlBad(problem);
      return;
    }
    ref.current?.focus();
    const sel = window.getSelection();
    if (sel && saved.current) {
      sel.removeAllRanges();
      sel.addRange(saved.current);
    }
    document.execCommand('createLink', false, url.trim());
    setLinkOpen(false);
    emit();
  }

  function onPaste(e: React.ClipboardEvent<HTMLDivElement>) {
    // Rebuild the pasted content from the supported tags only; images and everything else are dropped.
    e.preventDefault();
    const html = e.clipboardData.getData('text/html');
    const text = e.clipboardData.getData('text/plain');
    let md = text;
    if (html) {
      const clean = cleanPastedHtml(html, blocked);
      md = clean.md || text;
      setImagesRemoved(clean.imagesRemoved);
    }
    const frag = mdToDom(md, document);
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return;
    const range = sel.getRangeAt(0);
    range.deleteContents();
    range.insertNode(frag);
    range.collapse(false);
    emit();
  }

  const btn =
    'min-h-11 min-w-11 rounded-md border border-border px-3 font-semibold focus-visible:outline focus-visible:outline-2';
  return (
    <div className="space-y-2">
      <div role="group" aria-label={s.toolbarLabel} className="flex flex-wrap gap-2">
        <button type="button" className={btn} onClick={() => run('bold')}>
          <span className="sr-only">{s.bold}</span>
          <strong aria-hidden="true">B</strong>
        </button>
        <button type="button" className={btn} onClick={() => run('italic')}>
          <span className="sr-only">{s.italic}</span>
          <em aria-hidden="true">I</em>
        </button>
        <button type="button" className={btn} onClick={() => run('insertUnorderedList')}>
          {s.bullets}
        </button>
        <button type="button" className={btn} onClick={() => run('insertOrderedList')}>
          {s.numbers}
        </button>
        <button type="button" className={btn} onClick={openLink} aria-expanded={linkOpen}>
          {s.link}
        </button>
      </div>
      {linkOpen ? (
        <div className="flex flex-wrap items-end gap-2">
          <div>
            <label htmlFor={`${id}-url`} className="block font-semibold">
              {s.linkAddress}
            </label>
            <input
              id={`${id}-url`}
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              aria-invalid={urlBad !== null}
              aria-describedby={urlBad ?`${id}-url-error` : undefined}
              className="min-h-11 rounded-md border border-border px-3"
            />
          </div>
          <button type="button" className={btn} onClick={applyLink}>
            {s.linkApply}
          </button>
          <button type="button" className={btn} onClick={() => setLinkOpen(false)}>
            {s.linkCancel}
          </button>
          {urlBad ? (
            <p id={`${id}-url-error`} role="alert" className="w-full text-danger">
              {urlBad === 'not_https' || urlBad === 'empty' ? s.linkBad : pasteStrings.urlProblem[urlBad]}
            </p>
          ) : null}
        </div>
      ) : null}
      <div
        id={id}
        ref={ref}
        role="textbox"
        aria-multiline="true"
        aria-label={label}
        aria-describedby={describedBy}
        contentEditable
        suppressContentEditableWarning
        tabIndex={0}
        onInput={emit}
        onPaste={onPaste}
        className="min-h-32 rounded-md border border-border p-3 focus-visible:outline focus-visible:outline-2"
      />
      {imagesRemoved ? <p role="status">{pasteStrings.imagesRemoved}</p> : null}
    </div>
  );
}
