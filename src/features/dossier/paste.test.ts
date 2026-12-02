import { describe, expect, it } from 'vitest';
import { cleanPastedHtml, sectionForHeading, splitByHeadings } from './paste';
import {
  chipDomain,
  evidenceToMarkdown,
  isBlockedHost,
  parseEvidence,
  urlProblem,
  type EvidenceItem,
} from './evidence';
import { bodyProblems } from './model';

// Shaped like what Google Docs puts on the clipboard: one wrapper that is not bold, styled spans.
const GOOGLE_DOCS = `<meta charset='utf-8'><meta charset="utf-8"><b style="font-weight:normal;" id="docs-internal-guid-1a2b3c">
<h1 dir="ltr" style="line-height:1.38"><span style="font-size:20pt;font-weight:400">Definitions</span></h1>
<p dir="ltr"><span style="font-size:11pt;font-weight:400">By homework we mean </span><span style="font-size:11pt;font-weight:700">tasks done at home</span><span style="font-weight:400">.</span></p>
<p dir="ltr"><span style="font-style:italic;font-weight:400">An italic remark</span></p>
<h2 dir="ltr"><span>Case for</span></h2>
<ul style="margin-top:0"><li dir="ltr"><p dir="ltr"><span>Rest matters</span></p></li><li dir="ltr"><p dir="ltr"><span>Sleep helps</span></p></li></ul>
<ol><li dir="ltr"><p><span>First</span></p></li><li dir="ltr"><p><span>Second</span></p></li></ol>
<p><a href="https://www.google.com/url?q=https://news.example/a&amp;sa=D" style="text-decoration:none"><span>A news report</span></a></p>
<p><span><img src="https://lh7.googleusercontent.com/abc" width="200" height="100"></span></p>
</b>`;

// Shaped like Word: conditional comments, Mso classes, o:p tags, list paragraphs with a marker span.
const WORD = `<html xmlns:o="urn:schemas-microsoft-com:office:office"><head><style>p.MsoNormal{margin:0}</style></head><body lang=EN-IN>
<!--StartFragment-->
<h1><span style='font-size:16.0pt'>Case against</span></h1>
<p class=MsoNormal>Plain <b>bold words</b> and <i>slanted</i>.<o:p></o:p></p>
<p class=MsoListParagraphCxSpFirst style='text-indent:-.25in;mso-list:l0 level1 lfo1'><![if !supportLists]><span style='mso-list:Ignore'>·<span style='font:7.0pt "Times New Roman"'>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span></span><![endif]>Tired students learn less<o:p></o:p></p>
<p class=MsoListParagraphCxSpLast style='text-indent:-.25in;mso-list:l0 level1 lfo1'><![if !supportLists]><span style='mso-list:Ignore'>·<span>&nbsp;</span></span><![endif]>Habits form early<o:p></o:p></p>
<p class=MsoListParagraphCxSpFirst style='mso-list:l1 level1 lfo2'><span style='mso-list:Ignore'>1.<span>&nbsp;</span></span>Step one</p>
<p class=MsoListParagraphCxSpLast style='mso-list:l1 level1 lfo2'><span style='mso-list:Ignore'>2.<span>&nbsp;</span></span>Step two</p>
<p class=MsoNormal><span><img width=300 height=200 src="file:///C:/Users/x/clip_image001.png"></span></p>
<!--EndFragment-->
</body></html>`;

describe('paste from Google Docs', () => {
  const r = cleanPastedHtml(GOOGLE_DOCS);
  it('keeps headings, bold, italic and lists; the non-bold wrapper is not bold', () => {
    expect(r.md).toContain('### Definitions');
    expect(r.md).toContain('By homework we mean **tasks done at home**.');
    expect(r.md).toContain('*An italic remark*');
    expect(r.md).toContain('- Rest matters\n- Sleep helps');
    expect(r.md).toContain('1. First\n2. Second');
    expect(r.md).not.toContain('****');
    expect(r.md.startsWith('**')).toBe(false);
  });
  it('removes images and says so', () => {
    expect(r.imagesRemoved).toBe(true);
    expect(r.md).not.toMatch(/googleusercontent|img|!\[/);
  });
  it('gives only Markdown from our subset', () => {
    expect(r.md).not.toMatch(/<|style=|font-/);
  });
});

describe('paste from Word', () => {
  const r = cleanPastedHtml(WORD);
  it('keeps heading, bold, italic and both kinds of list; drops the bullet characters', () => {
    expect(r.md).toContain('### Case against');
    expect(r.md).toContain('**bold words**');
    expect(r.md).toContain('*slanted*');
    expect(r.md).toContain('- Tired students learn less\n- Habits form early');
    expect(r.md).toContain('1. Step one\n2. Step two');
    expect(r.md).not.toContain('·');
  });
  it('removes images and Word leftovers', () => {
    expect(r.imagesRemoved).toBe(true);
    expect(r.md).not.toMatch(/clip_image|MsoNormal|mso-|o:p|StartFragment|<|supportLists/);
  });
});

describe('hostile paste', () => {
  it.each([
    '<p>x</p><script>alert(1)</script>',
    '<p onclick="alert(1)">x</p>',
    '<p><a href="javascript:alert(1)">click</a></p>',
    '<p><a href="JaVaScRiPt:alert(1)">click</a></p>',
    '<p><a href="data:text/html;base64,PHNjcmlwdD4=">click</a></p>',
    '<p><a href="http://plain.invalid">click</a></p>',
    '<p><a href="//proto.invalid">click</a></p>',
    '<p><a href="https://user:pw@evil.invalid/">click</a></p>',
    '<p><a href="https://good.invalid@evil.invalid/">click</a></p>',
    '<iframe src="https://evil.invalid"></iframe><p>x</p>',
    '<svg onload="alert(1)"><text>x</text></svg><p>x</p>',
    '<style>body{background:url(https://tracker.invalid/p.png)}</style><p>x</p>',
  ])('%s', (html) => {
    const { md } = cleanPastedHtml(html);
    expect(md).not.toMatch(/javascript:|data:|http:|\/\/proto|evil|tracker|alert|<|onclick/i);
    expect(bodyProblems(md)).toEqual([]);
  });

  it('keeps the words of a link that is refused', () => {
    expect(cleanPastedHtml('<p><a href="javascript:alert(1)">read this</a></p>').md).toBe('read this');
  });

  it('drops links to blocked domains and their subdomains but keeps the words', () => {
    const html = '<p><a href="https://www.bad.example/x">one</a> <a href="https://ok.example/y">two</a></p>';
    expect(cleanPastedHtml(html, ['bad.example']).md).toBe('one [two](https://ok.example/y)');
  });

  it('a pasted bold wrapper with no text adds no stray marks', () => {
    expect(cleanPastedHtml('<p><b> </b>hello</p>').md).toBe('hello');
  });
});

describe('Paste a whole document', () => {
  const md = cleanPastedHtml(GOOGLE_DOCS + WORD).md;
  const chunks = splitByHeadings(md);
  it('splits by headings and suggests a section for each', () => {
    expect(chunks.map((c) => [c.heading, c.key])).toEqual([
      ['Definitions', 'definitions'],
      ['Case for', 'case_for'],
      ['Case against', 'case_against'],
    ]);
  });
  it('leaves unknown headings for the student to place, and keeps text before the first heading', () => {
    const out = splitByHeadings('Intro words\n\n### Random thoughts\n\nSome text\n\n### Sources\n\n- a');
    expect(out.map((c) => [c.heading, c.key])).toEqual([
      [null, null],
      ['Random thoughts', null],
      ['Sources', 'evidence'],
    ]);
  });
  it('maps common headings', () => {
    expect(sectionForHeading('Arguments against the motion')).toBe('case_against');
    expect(sectionForHeading('Points of information')).toBe('pois');
    expect(sectionForHeading('Why our side matters most')).toBe('weighing');
    expect(sectionForHeading('Banana')).toBeNull();
  });
});

describe('evidence rules', () => {
  const blocked = ['bad.example'];
  it('accepts https and refuses everything else', () => {
    expect(urlProblem('https://news.example/a', blocked)).toBeNull();
    expect(urlProblem('', blocked)).toBe('empty');
    expect(urlProblem('http://news.example/a', blocked)).toBe('not_https');
    expect(urlProblem('javascript:alert(1)', blocked)).toBe('not_https');
    expect(urlProblem('JAVASCRIPT:alert(1)', blocked)).toBe('not_https');
    expect(urlProblem('data:text/html,hi', blocked)).toBe('not_https');
    expect(urlProblem('//news.example/a', blocked)).toBe('not_https');
    expect(urlProblem('news.example/a', blocked)).toBe('invalid');
    expect(urlProblem('https://', blocked)).toBe('invalid');
    expect(urlProblem('https://localhost/a', blocked)).toBe('invalid');
    expect(urlProblem('https://user:pw@news.example/', blocked)).toBe('invalid');
    expect(urlProblem('https://news.example@evil.example/', blocked)).toBe('invalid');
  });
  it('refuses blocked domains, subdomains and any capitalisation, but not look-alikes', () => {
    expect(urlProblem('https://bad.example/x', blocked)).toBe('blocked');
    expect(urlProblem('https://WWW.Bad.Example/x', blocked)).toBe('blocked');
    expect(urlProblem('https://bad.example./x', blocked)).toBe('blocked');
    expect(urlProblem('https://notbad.example/x', blocked)).toBeNull();
    expect(isBlockedHost('a.b.bad.example', blocked)).toBe(true);
  });
  it('shows the domain on the chip without www', () => {
    expect(chipDomain('https://www.news.example/a/b?c=d')).toBe('news.example');
  });
  it('round-trips the evidence list and cleans text that would break the link', () => {
    const items: EvidenceItem[] = [
      { title: 'A [bad] (title) *x*', url: 'https://news.example/a', shows: 'Tired students\nscore lower', type: 'news' },
      { title: 'Study', url: 'https://uni.example/s', shows: '', type: 'study' },
    ];
    const md = evidenceToMarkdown(items);
    expect(md.split('\n')).toHaveLength(2);
    const back = parseEvidence(md);
    expect(back.rest).toBe('');
    expect(back.items.map((i) => i.url)).toEqual(['https://news.example/a', 'https://uni.example/s']);
    expect(back.items[0]!.shows).toBe('Tired students score lower');
    expect(bodyProblems(md)).toEqual([]);
  });
  it('keeps lines that are not evidence items instead of losing them', () => {
    expect(parseEvidence('- [T](https://a.example/) (news): ok\nsome pasted words').rest).toBe('some pasted words');
  });
});
