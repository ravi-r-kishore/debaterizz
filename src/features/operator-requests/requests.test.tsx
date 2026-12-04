import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { acknowledge, closeRequest, listRequests, openRequest, startErasure } from './api';
import { DataRequests, type RequestActions } from './DataRequests';
import { requestStrings as s } from './strings';
import type { RequestRow } from './api';

afterEach(cleanup);

const row = (over: Partial<RequestRow> = {}): RequestRow => ({
  id: 7,
  kind: 'access',
  due_at: '2026-12-30T00:00:00Z',
  days_left: 20,
  overdue: false,
  identity_check: 'registered_email',
  status: 'open',
  note: null,
  ...over,
});

const actions = (over: Partial<RequestActions> = {}): RequestActions => ({
  onOpen: vi.fn().mockResolvedValue(true),
  onAcknowledge: vi.fn().mockResolvedValue(true),
  onClose: vi.fn().mockResolvedValue(true),
  onExport: vi.fn().mockResolvedValue(true),
  onWithdraw: vi.fn().mockResolvedValue(true),
  onErase: vi.fn().mockResolvedValue(true),
  onCorrect: vi.fn().mockResolvedValue(true),
  ...over,
});

describe('api', () => {
  it('lists with the server function and returns [] on error', async () => {
    const rpc = vi.fn().mockResolvedValueOnce({ data: [row()], error: null }).mockResolvedValueOnce({ data: null, error: { message: 'x' } });
    expect(await listRequests({ rpc } as never)).toHaveLength(1);
    expect(rpc).toHaveBeenCalledWith('request_list');
    expect(await listRequests({ rpc } as never)).toEqual([]);
  });
  it('sends the right argument names', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: 1, error: null });
    const c = { rpc } as never;
    await openRequest(c, { kind: 'access', parent: 'p', child: 'c', identity: 'registered_email', note: 'n' });
    expect(rpc).toHaveBeenCalledWith('request_open', { p_kind: 'access', p_parent: 'p', p_child: 'c', p_identity: 'registered_email', p_note: 'n' });
    await acknowledge(c, 3);
    expect(rpc).toHaveBeenCalledWith('request_acknowledge', { p_id: 3 });
    await closeRequest(c, 3, 'done', 'All finished here');
    expect(rpc).toHaveBeenCalledWith('request_close', { p_id: 3, p_outcome: 'done', p_note: 'All finished here' });
    await startErasure(c, 3);
    expect(rpc).toHaveBeenCalledWith('request_erase_start', { p_id: 3 });
  });
  it('reports failure as false', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { message: 'x' } });
    expect(await acknowledge({ rpc } as never, 1)).toBe(false);
  });
});

describe('DataRequests', () => {
  it('shows an empty state', () => {
    render(<DataRequests rows={[]} {...actions()} />);
    expect(screen.getByText(s.empty)).toBeTruthy();
  });
  it('shows overdue and days left in words', () => {
    render(
      <DataRequests rows={[row(), row({ id: 8, overdue: true, days_left: -2 })]} {...actions()} />,
    );
    expect(screen.getByText(s.daysLeft(20))).toBeTruthy();
    expect(screen.getByText(s.overdue)).toBeTruthy();
  });
  it('acknowledges an open request', async () => {
    const a = actions();
    render(<DataRequests rows={[row()]} {...a} />);
    fireEvent.click(screen.getByRole('button', { name: s.acknowledge }));
    await waitFor(() => expect(a.onAcknowledge).toHaveBeenCalledWith(7));
  });
  it('refuses to close without a written outcome', async () => {
    const a = actions();
    render(<DataRequests rows={[row()]} {...a} />);
    fireEvent.click(screen.getByRole('button', { name: s.closeDone }));
    expect(screen.getByRole('alert').textContent).toBe(s.needNote);
    expect(a.onClose).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText(s.outcomeNote), { target: { value: 'Sent the export by email' } });
    fireEvent.click(screen.getByRole('button', { name: s.closeDone }));
    await waitFor(() => expect(a.onClose).toHaveBeenCalledWith(7, 'done', 'Sent the export by email'));
  });
  it('erasure says a second adult must confirm', async () => {
    const a = actions();
    render(<DataRequests rows={[row({ kind: 'erasure' })]} {...a} />);
    fireEvent.click(screen.getByRole('button', { name: s.erase }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe(s.eraseWaiting));
    expect(a.onErase).toHaveBeenCalledWith(7);
  });
  it('withdraw consent needs a typed confirmation', async () => {
    const a = actions();
    render(<DataRequests rows={[row({ kind: 'withdraw_consent' })]} {...a} />);
    fireEvent.click(screen.getByRole('button', { name: s.withdraw }));
    expect(a.onWithdraw).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText(s.typeConfirm), { target: { value: 'LOCK' } });
    fireEvent.click(screen.getByRole('button', { name: s.withdraw }));
    await waitFor(() => expect(a.onWithdraw).toHaveBeenCalledWith(7));
  });
  it('shows no action buttons on a closed request', () => {
    render(<DataRequests rows={[row({ status: 'done' })]} {...actions()} />);
    expect(screen.queryByRole('button', { name: s.acknowledge })).toBeNull();
    expect(screen.queryByRole('button', { name: s.closeDone })).toBeNull();
  });
  it('the open form needs both ids', async () => {
    const a = actions();
    render(<DataRequests rows={[]} {...a} />);
    fireEvent.click(screen.getByRole('button', { name: s.open.submit }));
    expect(screen.getByRole('alert').textContent).toBe(s.open.needIds);
    expect(a.onOpen).not.toHaveBeenCalled();
  });
});
