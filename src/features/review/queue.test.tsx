import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueueView, type QueueViewProps } from './QueueView';
import { ageChip, ageLabel, stepIndex, type QueueRow } from './queue';

afterEach(cleanup);

const row = (n: number, over: Partial<QueueRow> = {}): QueueRow => ({
  id: `i${n}`,
  type: 'motion',
  title: `Motion ${n}`,
  submittedAt: '2026-01-01T00:00:00Z',
  ageHours: n,
  isOwn: false,
  claimedByOther: false,
  claimedByMe: false,
  ...over,
});

function setup(over: Partial<QueueViewProps> = {}) {
  const props: QueueViewProps = {
    rows: [row(1), row(30), row(60)],
    selectedId: null,
    preview: { type: 'motion', title: 'Motion 1', body: 'Context <script>alert(1)</script>', link: null },
    type: null,
    search: '',
    message: null,
    undoItem: null,
    onFilter: vi.fn(),
    onSelect: vi.fn(),
    onClaim: vi.fn(),
    onRelease: vi.fn(),
    onDecide: vi.fn(),
    onUndo: vi.fn(),
    ...over,
  };
  render(<QueueView {...props} />);
  return props;
}

describe('queue helpers', () => {
  it('age chips switch at 24 and 48 hours', () => {
    expect([0, 23, 24, 47, 48, 200].map(ageChip)).toEqual(['normal', 'normal', 'amber', 'amber', 'red', 'red']);
  });
  it('labels ages', () => {
    expect(ageLabel(0)).toBe('under an hour');
    expect(ageLabel(5)).toBe('5 h');
    expect(ageLabel(72)).toBe('3 days');
  });
  it('steps stay inside the list', () => {
    expect(stepIndex(-1, 1, 3)).toBe(0);
    expect(stepIndex(-1, -1, 3)).toBe(2);
    expect(stepIndex(2, 1, 3)).toBe(2);
    expect(stepIndex(0, -1, 3)).toBe(0);
    expect(stepIndex(0, 1, 0)).toBe(-1);
  });
});

describe('QueueView', () => {
  it('lists items in the order given with age text', () => {
    setup();
    const names = screen.getAllByRole('listitem').map((li) => li.textContent);
    expect(names[0]).toContain('Motion 1');
    expect(names[2]).toContain('2 days');
  });
  it('shows an empty state', () => {
    setup({ rows: [] });
    expect(screen.getByText(/Nothing is waiting/)).toBeTruthy();
  });
  it('selects with a click and with J and K', () => {
    const p = setup({ selectedId: 'i30' });
    fireEvent.click(screen.getByText('Motion 1'));
    expect(p.onSelect).toHaveBeenCalledWith('i1');
    fireEvent.keyDown(window, { key: 'j' });
    expect(p.onSelect).toHaveBeenCalledWith('i60');
    fireEvent.keyDown(window, { key: 'k' });
    expect(p.onSelect).toHaveBeenCalledWith('i1');
  });
  it('A approves the selected item, but not your own or a claimed one', () => {
    const p = setup({ selectedId: 'i1' });
    fireEvent.keyDown(window, { key: 'a' });
    expect(p.onDecide).toHaveBeenCalledWith('i1', 'approve', '');
    cleanup();
    const own = setup({ rows: [row(1, { isOwn: true })], selectedId: 'i1' });
    fireEvent.keyDown(window, { key: 'a' });
    expect(own.onDecide).not.toHaveBeenCalled();
    cleanup();
    const taken = setup({ rows: [row(1, { claimedByOther: true })], selectedId: 'i1' });
    fireEvent.keyDown(window, { key: 'a' });
    expect(taken.onDecide).not.toHaveBeenCalled();
  });
  it('keys are ignored while typing in a field', () => {
    const p = setup({ selectedId: 'i1' });
    fireEvent.keyDown(screen.getByLabelText('Search by title'), { key: 'a' });
    expect(p.onDecide).not.toHaveBeenCalled();
  });
  it('R moves to the reason box', () => {
    setup({ selectedId: 'i1' });
    fireEvent.keyDown(window, { key: 'r' });
    expect(document.activeElement?.hasAttribute('data-reason-input')).toBe(true);
  });
  it('request changes needs a reason, and a quick reason fills it in', async () => {
    const p = setup({ selectedId: 'i1' });
    fireEvent.click(screen.getByRole('button', { name: 'Request changes' }));
    expect(p.onDecide).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Quick reasons'), { target: { value: 'Please add a source for the main claim.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Request changes' }));
    await waitFor(() =>
      expect(p.onDecide).toHaveBeenCalledWith('i1', 'request_changes', 'Please add a source for the main claim.'),
    );
  });
  it('shows a checklist for the type and renders the preview inert', () => {
    setup({ rows: [row(1, { type: 'blog_post' })], selectedId: 'i1' });
    expect(screen.getByText('No student names or photos')).toBeTruthy();
    expect(document.querySelector('script')).toBeNull();
  });
  it('offers claim, and disables decisions on an item someone else holds', () => {
    const p = setup({ selectedId: 'i1' });
    fireEvent.click(screen.getByRole('button', { name: "I'm reviewing this" }));
    expect(p.onClaim).toHaveBeenCalledWith('i1');
    cleanup();
    setup({ rows: [row(1, { claimedByOther: true })], selectedId: 'i1' });
    expect((screen.getByRole('button', { name: 'Approve' }) as HTMLButtonElement).disabled).toBe(true);
  });
  it('shows Undo after an approval', () => {
    const p = setup({ message: 'Approved.', undoItem: 'i1' });
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(p.onUndo).toHaveBeenCalledWith('i1');
  });
  it('opens and closes the keyboard help', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Keyboard keys' }));
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
