import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { DossierMarkdown } from './DossierMarkdown';
import { DossierView } from './DossierView';
import {
  MAX_LINKS,
  MAX_WORDS,
  bodyProblems,
  countLinks,
  countWords,
  emptyDossier,
  fromMarkdown,
  toMarkdown,
} from './model';

afterEach(cleanup);

const XSS = [
  '<script>alert(1)</script>',
  '<img src=x onerror=alert(1)>',
  '<iframe src="https://evil.invalid"></iframe>',
  '[click](javascript:alert(1))',
  '[click](JaVaScRiPt:alert(1))',
  '[click](data:text/html;base64,PHNjcmlwdD4=)',
  '[click](http://plain.invalid)',
  '[click](//protocol-relative.invalid)',
  '<a href="javascript:alert(1)">x</a>',
  '![pic](https://tracker.invalid/pixel.png)',
  '<svg onload=alert(1)>',
];

describe('DossierMarkdown renders hostile input inert', () => {
  it.each(XSS)('%s', (src) => {
    const { container } = render(<DossierMarkdown source={src} />);
    expect(container.querySelector('script, img, iframe, svg, object, embed, style')).toBeNull();
    for (const a of Array.from(container.querySelectorAll('a'))) {
      expect(a.getAttribute('href') ?? '').toMatch(/^https:\/\//);
    }
    for (const el of Array.from(container.querySelectorAll('*'))) {
      expect(el.getAttributeNames().filter((n) => n.startsWith('on'))).toEqual([]);
    }
  });
  it('shows the text itself, not as markup', () => {
    const { container } = render(<DossierMarkdown source="<b>not bold</b>" />);
    expect(container.querySelector('b')).toBeNull();
    expect(container.textContent).toContain('<b>not bold</b>');
  });
  it('keeps good https links, opening safely', () => {
    render(<DossierMarkdown source="See [the report](https://example.invalid/r) now" />);
    const a = screen.getByRole('link', { name: 'the report' });
    expect(a.getAttribute('href')).toBe('https://example.invalid/r');
    expect(a.getAttribute('rel')).toContain('noopener');
    expect(a.getAttribute('rel')).toContain('nofollow');
  });
  it('renders bold, italic and lists', () => {
    const { container } = render(<DossierMarkdown source={'**b** and *i*\n\n- one\n- two\n\n1. first\n2. second'} />);
    expect(container.querySelector('strong')?.textContent).toBe('b');
    expect(container.querySelector('em')?.textContent).toBe('i');
    expect(container.querySelectorAll('ul li')).toHaveLength(2);
    expect(container.querySelectorAll('ol li')).toHaveLength(2);
  });
});

describe('dossier model', () => {
  it('round-trips sections through Markdown', () => {
    const d = { ...emptyDossier(), motion: 'This house would fake it', case_for: 'Claim one' };
    const back = fromMarkdown(toMarkdown(d));
    expect(back.motion).toBe('This house would fake it');
    expect(back.case_for).toBe('Claim one');
    expect(back.weighing).toBe('');
  });
  it('counts words and links, and flags the limits', () => {
    expect(countWords('one two  three\nfour')).toBe(4);
    expect(countLinks('[a](https://x.invalid) [b](https://y.invalid)')).toBe(2);
    expect(bodyProblems('fine')).toEqual([]);
    expect(bodyProblems('word '.repeat(MAX_WORDS + 1))).toContain('too_many_words');
    expect(bodyProblems('[a](https://x.invalid) '.repeat(MAX_LINKS + 1))).toContain('too_many_links');
    expect(bodyProblems('[a](http://x.invalid)')).toContain('bad_link');
    expect(bodyProblems('[a](javascript:alert(1))')).toContain('bad_link');
  });
});

describe('DossierView', () => {
  it('header carries a decorative cover', () => {
    const { container } = render(<DossierView motion="This house bans homework" body="x" authorName={null} facultyVerified={false} />);
    const img = container.querySelector('img');
    expect(img?.getAttribute('alt')).toBe('');
    expect(img?.getAttribute('src')).toContain('motion-homework');
  });
  it('shows the Faculty Verified badge only when set', () => {
    const base = { motion: 'This house would fake it', body: '## Weighing\n\nWhy it matters', authorName: 'Student One' };
    const { rerender } = render(<DossierView {...base} facultyVerified={false} />);
    expect(screen.queryByText('Faculty Verified')).toBeNull();
    rerender(<DossierView {...base} facultyVerified />);
    expect(screen.getByText('Faculty Verified')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('This house would fake it');
  });
});
