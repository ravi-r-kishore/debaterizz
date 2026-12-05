import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ReportsInbox } from './ReportsInbox';
import { inboxStrings as s } from './inboxStrings';

afterEach(cleanup);

const row = (id: string, hours: number, status = 'open', extra: Record<string, unknown> = {}) => ({
  id,
  item_type: 'motion',
  category: 'rude',
  must_escalate: false,
  status,
  age_hours: hours,
  item_text: `Item ${id}`,
  reporter_name: 'Fake Reporter',
  created_at: '2026-12-01T10:00:00Z',
  escalated: false,
  note_count: 0,
  ...extra,
});

function fakeDb(rows: unknown[]) {
  const rpc = vi.fn(async (...call: [string, unknown?]) => {
    if (call[0] === 'reports_inbox') return { data: rows, error: null };
    if (call[0] === 'report_notes_for') return { data: [{ id: 1, note: 'Checked once', created_at: '2026-12-02T10:00:00Z', is_mine: true }], error: null };
    if (call[0] === 'report_note_add') return { data: null, error: null };
    return { data: null, error: { code: 'x' } };
  });
  return { rpc } as unknown as NonNullable<Parameters<typeof ReportsInbox>[0]['db']> & { rpc: typeof rpc };
}

describe('T-141 reports inbox', () => {
  it('lists open reports first, oldest first, and shows each status as a word', async () => {
    const db = fakeDb([row('new', 2), row('old', 70, 'in_review'), row('mid', 20, 'actioned')]);
    render(<ReportsInbox db={db} canAct />);
    await screen.findByText('Item old');
    const items = screen.getAllByRole('listitem').map((li) => li.textContent ?? '');
    expect(items[0]).toContain('Item old');
    expect(items[1]).toContain('Item new');
    expect(items[2]).toContain('Item mid');
    expect(items[0]).toContain(s.status.in_review);
    expect(items[1]).toContain(s.status.open);
    expect(items[2]).toContain(s.status.actioned);
  });

  it('UX review (safety): the council never sees who reported; the Operator does', async () => {
    render(<ReportsInbox db={fakeDb([row('r1', 2)])} canAct />);
    await screen.findByText('Item r1');
    expect(document.body.textContent).not.toContain('Fake Reporter');
    cleanup();
    render(<ReportsInbox db={fakeDb([row('r1', 2)])} canAct showReporter />);
    await screen.findByText('Item r1');
    expect(document.body.textContent).toContain(s.reportedBy('Fake Reporter'));
  });

  it('flags a safety report for the Operator and shows how long it has waited', async () => {
    render(<ReportsInbox db={fakeDb([row('s1', 50, 'open', { category: 'self_harm', must_escalate: true })])} canAct />);
    await screen.findByText('Item s1');
    expect(screen.getByText(s.mustEscalate)).toBeTruthy();
    expect(screen.getByText(s.waiting(50))).toBeTruthy();
  });

  it('has an empty state', async () => {
    render(<ReportsInbox db={fakeDb([])} canAct />);
    await screen.findByText(s.empty);
  });

  it('opens the notes and adds one', async () => {
    const db = fakeDb([row('r1', 5)]);
    render(<ReportsInbox db={db} canAct />);
    await screen.findByText('Item r1');
    fireEvent.click(screen.getByRole('button', { name: s.showNotes }));
    await screen.findByText('Checked once');
    expect(screen.getByText(s.noteWarning)).toBeTruthy();
    fireEvent.change(screen.getByLabelText(s.noteLabel), { target: { value: 'Looked, waiting for a second view' } });
    fireEvent.click(screen.getByRole('button', { name: s.addNote }));
    await waitFor(() =>
      expect(db.rpc).toHaveBeenCalledWith('report_note_add', { p_report: 'r1', p_note: 'Looked, waiting for a second view' }),
    );
  });

  it('read-only viewers cannot add notes', async () => {
    render(<ReportsInbox db={fakeDb([row('r1', 5)])} canAct={false} />);
    await screen.findByText('Item r1');
    fireEvent.click(screen.getByRole('button', { name: s.showNotes }));
    await screen.findByText('Checked once');
    expect(screen.queryByRole('button', { name: s.addNote })).toBeNull();
  });

  it('never shows the reporter name beside a reported child item text beyond what the server sent', async () => {
    render(<ReportsInbox db={fakeDb([row('r1', 5)])} canAct />);
    await screen.findByText('Item r1');
    expect(document.body.textContent).not.toMatch(/@|email|ip address/i);
  });
  it('says hours under two days, then days, and "Sent … ago" once a report is acted on', async () => {
    expect(s.waiting(5)).toBe('Waiting 5 hours');
    expect(s.waiting(53)).toBe('Waiting 2 days');
    render(<ReportsInbox db={fakeDb([row('a1', 53, 'actioned'), row('o1', 3)])} canAct />);
    await screen.findByText('Item a1');
    expect(screen.getByText(s.sent(53))).toBeTruthy();
    expect(s.sent(53)).toBe('Sent 2 days ago');
    expect(screen.getByText(s.waiting(3))).toBeTruthy();
    expect(document.body.textContent).not.toContain('Waiting 2 days');
  });
});
