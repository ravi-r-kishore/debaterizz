import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { confirmTakedown, hiddenReview, listHidden, listOver48, listTakedowns, cancelTakedown } from './api';
import { Hidden, type HiddenActions } from './Hidden';
import { hiddenStrings as s } from './strings';

afterEach(cleanup);

const actions = (over: Partial<HiddenActions> = {}): HiddenActions => ({
  hidden: [
    { id: 3, action: 'hide', item_type: 'blog', item_text: 'a hidden post', reason: 'rude', council_name: 'Sam', created_at: '2026-12-01', days_waiting: 4 },
  ],
  takedowns: [{ id: 9, item_type: 'blog', item_id: 'i1', reason: 'Parent asked', requested_at: '2026-12-01', mine: false }],
  over48: [{ id: 'r1', item_type: 'chat', category: 'safety', must_escalate: true, status: 'open', age_hours: 60 }],
  onReview: vi.fn().mockResolvedValue(true),
  onConfirmTakedown: vi.fn().mockResolvedValue(true),
  onCancelTakedown: vi.fn().mockResolvedValue(true),
  ...over,
});

describe('api', () => {
  it('uses the right server functions', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: [], error: null });
    const c = { rpc } as never;
    await listHidden(c);
    expect(rpc).toHaveBeenCalledWith('hidden_by_council');
    await listTakedowns(c);
    expect(rpc).toHaveBeenCalledWith('takedown_pending');
    await listOver48(c);
    expect(rpc).toHaveBeenCalledWith('reports_over_48h');
    await hiddenReview(c, 3, 'escalate');
    expect(rpc).toHaveBeenCalledWith('hidden_review', { p_action: 3, p_decision: 'escalate' });
    await confirmTakedown(c, 9);
    expect(rpc).toHaveBeenCalledWith('takedown_confirm', { p_id: 9 });
    await cancelTakedown(c, 9);
    expect(rpc).toHaveBeenCalledWith('takedown_cancel', { p_id: 9 });
  });
  it('gives empty lists or false on errors', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { message: 'x' } });
    expect(await listHidden({ rpc } as never)).toEqual([]);
    expect(await confirmTakedown({ rpc } as never, 1)).toBe(false);
  });
});

describe('Hidden', () => {
  it('lets the Operator confirm, restore or escalate a hidden item', async () => {
    const a = actions();
    render(<Hidden {...a} />);
    fireEvent.click(screen.getByRole('button', { name: s.confirm }));
    await waitFor(() => expect(a.onReview).toHaveBeenCalledWith(3, 'confirm'));
    fireEvent.click(screen.getByRole('button', { name: s.restore }));
    await waitFor(() => expect(a.onReview).toHaveBeenCalledWith(3, 'restore'));
    fireEvent.click(screen.getByRole('button', { name: s.escalate }));
    await waitFor(() => expect(a.onReview).toHaveBeenCalledWith(3, 'escalate'));
  });
  it('disables Confirm on a takedown the viewer asked for', () => {
    render(<Hidden {...actions({ takedowns: [{ id: 9, item_type: 'blog', item_id: 'i1', reason: 'x', requested_at: '2026-12-01', mine: true }] })} />);
    expect((screen.getByRole('button', { name: s.confirmTakedown }) as HTMLButtonElement).disabled).toBe(true);
  });
  it('confirms a takedown asked for by the other adult', async () => {
    const a = actions();
    render(<Hidden {...a} />);
    fireEvent.click(screen.getByRole('button', { name: s.confirmTakedown }));
    await waitFor(() => expect(a.onConfirmTakedown).toHaveBeenCalledWith(9));
  });
  it('shows reports over 48 hours and says when must escalate', () => {
    render(<Hidden {...actions()} />);
    expect(screen.getByText(s.mustEscalate)).toBeTruthy();
  });
  it('shows an empty message for each list', () => {
    render(<Hidden {...actions({ hidden: [], takedowns: [], over48: [] })} />);
    expect(screen.getAllByText(s.none).length).toBe(3);
  });
  it('UX review: a capitalised type, "1 day ago", and the title above the metadata', () => {
    render(
      <Hidden
        {...actions({
          hidden: [{ id: 4, action: 'hide', item_type: 'motion', item_text: 'THW ban homework', reason: 'rude', council_name: 'Sam', created_at: '2026-12-01', days_waiting: 1 }],
        })}
      />,
    );
    const title = screen.getByText('THW ban homework');
    const meta = screen.getByText(/Motion · Hidden by Sam · 1 day ago/);
    expect(title.compareDocumentPosition(meta) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/1 days/);
  });
});
