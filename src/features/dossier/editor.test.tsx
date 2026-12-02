import { afterEach, describe, expect, it } from 'vitest';
import { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { DossierEditor, type DossierDraft } from './DossierEditor';
import { domToMd, mdToDom } from './richtext';
import { emptyDossier } from './model';
import { guideFor } from './template';

afterEach(cleanup);

const start = (): DossierDraft => ({
  motion: 'This house would ban homework',
  side: 'proposition',
  level: 'junior',
  sections: emptyDossier(),
});

function Harness({ initial = start(), onValue }: { initial?: DossierDraft; onValue?: (d: DossierDraft) => void }) {
  const [v, setV] = useState(initial);
  onValue?.(v);
  return <DossierEditor value={v} onChange={setV} />;
}

function htmlToMd(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return domToMd(doc.body);
}

describe('richtext conversion', () => {
  it('round-trips the supported subset', () => {
    const md = 'Hello **bold** and *it* [src](https://a.example/x).\n\n- one\n- two\n\n1. first\n2. second';
    const div = document.createElement('div');
    div.appendChild(mdToDom(md));
    expect(domToMd(div)).toBe(md);
  });

  it('keeps headings text, lists, bold and https links from pasted HTML', () => {
    const md = htmlToMd(
      '<h1>Title</h1><p>Some <b>bold</b> <a href="https://ok.example">link</a></p><ul><li>a</li><li>b</li></ul>',
    );
    expect(md).toContain('Title');
    expect(md).toContain('**bold**');
    expect(md).toContain('[link](https://ok.example)');
    expect(md).toContain('- a\n- b');
  });

  it.each([
    '<script>alert(1)</script><p>x</p>',
    '<p><img src="https://t.invalid/p.png" onerror="alert(1)">x</p>',
    '<p><a href="javascript:alert(1)">bad</a></p>',
    '<p><a href="http://plain.invalid">bad</a></p>',
    '<p onclick="alert(1)"><svg onload="alert(1)"></svg>x</p>',
  ])('drops unsafe parts: %s', (html) => {
    const md = htmlToMd(html);
    expect(md).not.toMatch(/script|alert|<|javascript:|http:|\.png/);
  });

  it('never builds DOM from hostile Markdown text', () => {
    const div = document.createElement('div');
    div.appendChild(mdToDom('<img src=x onerror=alert(1)> [a](javascript:alert(1))'));
    expect(div.querySelector('img, script, a')).toBeNull();
  });
});

describe('DossierEditor', () => {
  it('labels every box and has the outline and progress bar', () => {
    render(<Harness />);
    expect(screen.getByRole('navigation', { name: 'Dossier outline' })).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: 'Dossier progress' })).toBeTruthy();
    // Evidence is a structured list (title, link, what it shows), not a free text box.
    expect(screen.getByLabelText('Title of the source')).toBeTruthy();
    for (const name of ['Definitions', 'Case for', 'Case against', 'Likely POIs', 'Weighing']) {
      expect(screen.getByRole('textbox', { name })).toBeTruthy();
    }
    expect(screen.getByLabelText('Motion')).toBeTruthy();
  });

  it('shows the Junior sentence starter and an example on request, but fewer prompts for seniors', () => {
    expect(guideFor('junior', 'case_for').starter).toBe('This matters because...');
    expect(guideFor('senior', 'case_for').starter).toBe('');
    render(<Harness />);
    expect(screen.getAllByText('This matters because...').length).toBeGreaterThan(0);
    fireEvent.click(screen.getAllByRole('button', { name: 'See an example' })[0]!);
    expect(screen.getByText(/Example:/)).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Hide the example' })).toHaveLength(1);
  });

  it('moves step by step with Back and Next, reachable by keyboard (real buttons)', () => {
    render(<Harness />);
    expect(screen.getByText('Step 1 of 7')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Step 2 of 7')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByText('Step 1 of 7')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Back' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('reports typing as Markdown and updates progress and word count', () => {
    let latest = start();
    render(<Harness onValue={(d) => (latest = d)} />);
    const box = screen.getByRole('textbox', { name: 'Definitions' });
    box.textContent = 'By homework we mean tasks done at home';
    fireEvent.input(box);
    expect(latest.sections.definitions).toBe('By homework we mean tasks done at home');
    expect(screen.getByText(/2 of 7 sections started/)).toBeTruthy();
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('29');
  });

  it('warns when the limits are passed', () => {
    const big = start();
    big.sections.case_for = Array.from({ length: 21 }, (_, i) => `[s${i}](https://e.example/${i})`).join(' ');
    render(<Harness initial={big} />);
    expect(screen.getByRole('alert').textContent).toContain('more than 20 links');
  });

  it('only accepts https links from the link form', () => {
    render(<Harness />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Add link' })[0]!);
    const input = screen.getAllByLabelText(/Link address/)[0] as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'javascript:alert(1)' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(screen.getByText('Links must start with https://')).toBeTruthy();
  });
});
