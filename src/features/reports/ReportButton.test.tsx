import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ReportButton, resetReportedForTests } from './ReportButton';
import { reportStrings as s } from './reports';

afterEach(() => {
  cleanup();
  resetReportedForTests();
});

const okDb = () => ({ rpc: vi.fn().mockResolvedValue({ data: 'r1', error: null }) });

async function openDialog() {
  fireEvent.click(screen.getByRole('button', { name: s.button }));
  await screen.findByRole('dialog');
}

describe('T-141 report button and dialog', () => {
  it('opens a dialog that asks for a category and sends nothing until one is chosen', async () => {
    const db = okDb();
    render(<ReportButton type="motion" id="m1" db={db} />);
    await openDialog();
    expect((screen.getByRole('button', { name: s.send }) as HTMLButtonElement).disabled).toBe(true);
    expect(db.rpc).not.toHaveBeenCalled();
    expect(screen.getAllByRole('radio')).toHaveLength(10);
  });

  it('sends the chosen category and the note, then shows the reported state', async () => {
    const db = okDb();
    render(<ReportButton type="resource" id="x9" db={db} />);
    await openDialog();
    fireEvent.click(screen.getByRole('radio', { name: s.categories.spam }));
    fireEvent.change(screen.getByLabelText(s.noteLabel), { target: { value: ' looks like an advert ' } });
    fireEvent.click(screen.getByRole('button', { name: s.send }));
    await waitFor(() =>
      expect(db.rpc).toHaveBeenCalledWith('submit_report', {
        p_type: 'resource',
        p_id: 'x9',
        p_category: 'spam',
        p_reason: 'looks like an advert',
      }),
    );
    await screen.findByText(s.results.ok);
    // the reporter sees it as reported, and cannot report twice
    const done = await screen.findByRole('button', { name: s.reportedButton });
    expect((done as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByRole('button', { name: s.button })).toBeNull();
  });

  it('the reported state is kept if the same item is shown again', async () => {
    const db = okDb();
    const first = render(<ReportButton type="dossier" id="d1" db={db} />);
    await openDialog();
    fireEvent.click(screen.getByRole('radio', { name: s.categories.rude }));
    fireEvent.click(screen.getByRole('button', { name: s.send }));
    await screen.findByRole('button', { name: s.reportedButton });
    first.unmount();
    render(<ReportButton type="dossier" id="d1" db={db} />);
    expect(screen.getByRole('button', { name: s.reportedButton })).toBeTruthy();
  });

  it('a server "already reported" also shows the reported state', async () => {
    const db = { rpc: vi.fn().mockResolvedValue({ data: null, error: { code: 'P0001', message: 'you already reported this' } }) };
    render(<ReportButton type="blog_post" id="b1" db={db} />);
    await openDialog();
    fireEvent.click(screen.getByRole('radio', { name: s.categories.other }));
    fireEvent.click(screen.getByRole('button', { name: s.send }));
    await screen.findByRole('button', { name: s.reportedButton });
  });

  it('reporting your own item says so and stays reportable', async () => {
    const db = { rpc: vi.fn().mockResolvedValue({ data: null, error: { code: '42501', message: 'you cannot report your own item' } }) };
    render(<ReportButton type="motion" id="m2" db={db} />);
    await openDialog();
    fireEvent.click(screen.getByRole('radio', { name: s.categories.off_topic }));
    fireEvent.click(screen.getByRole('button', { name: s.send }));
    await screen.findByText(s.results.own);
    expect(screen.queryByRole('button', { name: s.reportedButton })).toBeNull();
  });

  it('the button names the item for screen readers', () => {
    render(<ReportButton type="motion" id="m3" label="Report this motion" db={okDb()} />);
    expect(screen.getByRole('button', { name: 'Report this motion' })).toBeTruthy();
  });

  it('safety categories are shown as their own group, with no shaming words', async () => {
    render(<ReportButton type="chat_message" id="c1" db={okDb()} />);
    await openDialog();
    expect(screen.getByRole('group', { name: s.seriousGroup })).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/punish|shame|you lost/i);
  });
});
