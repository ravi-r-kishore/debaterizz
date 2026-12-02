import { afterEach, describe, expect, it } from 'vitest';
import { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { DossierEditor, type DossierDraft } from './DossierEditor';
import { EvidenceBuilder } from './EvidenceBuilder';
import { emptyDossier } from './model';

afterEach(cleanup);

function Evidence({ blocked = ['bad.example'] }: { blocked?: string[] }) {
  const [v, setV] = useState('');
  return (
    <>
      <EvidenceBuilder value={v} onChange={setV} blocked={blocked} />
      <pre data-testid="md">{v}</pre>
    </>
  );
}

function fill(title: string, url: string, shows = '') {
  fireEvent.change(screen.getByLabelText('Title of the source'), { target: { value: title } });
  fireEvent.change(screen.getByLabelText('Link'), { target: { value: url } });
  fireEvent.change(screen.getByLabelText('What it shows, in one line'), { target: { value: shows } });
  fireEvent.click(screen.getByRole('button', { name: 'Add this source' }));
}

describe('EvidenceBuilder', () => {
  it('adds a source as a chip with its domain and stores it as Markdown', () => {
    render(<Evidence />);
    fill('Sleep report', 'https://www.news.example/a', 'Tired students score lower');
    expect(screen.getByText('news.example')).toBeTruthy();
    expect(screen.getByTestId('md').textContent).toBe(
      '- [Sleep report](https://www.news.example/a) (news): Tired students score lower',
    );
  });

  it.each([
    ['http://news.example/a', 'Links must start with https://'],
    ['javascript:alert(1)', 'Links must start with https://'],
    ['https://www.bad.example/a', 'The council has blocked this website, so it cannot be used as a source.'],
  ])('refuses %s', (url, message) => {
    render(<Evidence />);
    fill('A title', url);
    expect(screen.getByRole('alert').textContent).toBe(message);
    expect(screen.getByTestId('md').textContent).toBe('');
  });

  it('asks for a title because we never open the link', () => {
    render(<Evidence />);
    fill('', 'https://news.example/a');
    expect(screen.getByRole('alert').textContent).toContain('type a title');
  });

  it('removes a source', () => {
    render(<Evidence />);
    fill('One', 'https://a.example/1');
    fill('Two', 'https://b.example/2');
    fireEvent.click(screen.getByRole('button', { name: 'Remove One' }));
    expect(screen.getByTestId('md').textContent).not.toContain('One');
    expect(screen.getByTestId('md').textContent).toContain('Two');
  });
});

const start = (): DossierDraft => ({
  motion: 'M',
  side: 'both',
  level: 'junior',
  sections: emptyDossier(),
});

describe('Paste a whole document', () => {
  function Harness({ onValue }: { onValue: (d: DossierDraft) => void }) {
    const [v, setV] = useState(start());
    onValue(v);
    return <DossierEditor value={v} onChange={setV} blocked={['bad.example']} />;
  }
  const paste = (html: string) =>
    fireEvent.paste(screen.getByLabelText('Paste your document here'), {
      clipboardData: { getData: (t: string) => (t === 'text/html' ? html : 'plain') },
    });

  it('splits by headings, lets the student check each part, then adds them', () => {
    let latest = start();
    render(<Harness onValue={(d) => (latest = d)} />);
    fireEvent.click(screen.getByRole('button', { name: 'Paste a whole document' }));
    paste(
      '<h1>Definitions</h1><p>Homework means <b>tasks</b></p><h1>Odd heading</h1><p>Loose <img src="x"> text <a href="https://www.bad.example/z">blocked</a></p>',
    );
    expect(screen.getByText('Pictures were taken out. Only text, lists, bold, italic and links are kept.')).toBeTruthy();
    const selects = screen.getAllByLabelText('Put this in') as HTMLSelectElement[];
    expect(selects).toHaveLength(2);
    expect(selects[0]!.value).toBe('definitions');
    expect(selects[1]!.value).toBe(''); // unknown heading: the student must choose
    fireEvent.change(selects[1]!, { target: { value: 'weighing' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add the checked parts' }));
    expect(latest.sections.definitions).toBe('Homework means **tasks**');
    expect(latest.sections.weighing).toBe('Loose text blocked');
  });

  it('adds nothing until a part has a section', () => {
    render(<Harness onValue={() => undefined} />);
    fireEvent.click(screen.getByRole('button', { name: 'Paste a whole document' }));
    paste('<h1>Odd heading</h1><p>text</p>');
    expect((screen.getByRole('button', { name: 'Add the checked parts' }) as HTMLButtonElement).disabled).toBe(true);
  });
});
