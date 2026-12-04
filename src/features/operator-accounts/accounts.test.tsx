import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { accountPage, accountSearch, addAppealNote, confirmAction, lockAccount, requestAction } from './api';
import { Accounts, type AccountActions } from './Accounts';
import { accountStrings as s } from './strings';

afterEach(cleanup);

const actions = (over: Partial<AccountActions> = {}): AccountActions => ({
  onSearch: vi.fn().mockResolvedValue([{ id: 'u1', display_name: 'Test Student', role: 'student', status: 'active', grade: 9 }]),
  onOpenPage: vi.fn().mockResolvedValue({
    id: 'u1', display_name: 'Test Student', role: 'student', status: 'active', grade: 9,
    school_text: null, photo: 'none', last_active_at: null, lock: null, removal: null, consents: [], events: [],
  }),
  onLock: vi.fn().mockResolvedValue(true),
  onUnlock: vi.fn().mockResolvedValue(true),
  onRequest: vi.fn().mockResolvedValue(true),
  onAppeal: vi.fn().mockResolvedValue(true),
  onConfirm: vi.fn().mockResolvedValue(true),
  onCancel: vi.fn().mockResolvedValue(true),
  pending: [],
  ...over,
});

describe('api', () => {
  it('sends the reason with every lookup and action', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: [], error: null });
    const c = { rpc } as never;
    await accountSearch(c, 'ab', 'Checking a parent report');
    expect(rpc).toHaveBeenCalledWith('account_search', { p_query: 'ab', p_reason: 'Checking a parent report' });
    await accountPage(c, 'u1', 'Checking a parent report');
    expect(rpc).toHaveBeenCalledWith('account_page', { p_subject: 'u1', p_reason: 'Checking a parent report' });
    await lockAccount(c, 'u1', 'Safety concern raised', null);
    expect(rpc).toHaveBeenCalledWith('account_lock', { p_subject: 'u1', p_reason: 'Safety concern raised', p_until: null });
    await requestAction(c, { kind: 'delete_account', subject: 'u1', reason: 'Parent asked in writing', basis: 'parent_request' });
    expect(rpc).toHaveBeenCalledWith('staff_request', {
      p_kind: 'delete_account', p_subject: 'u1', p_reason: 'Parent asked in writing', p_basis: 'parent_request', p_checks: null,
    });
    await confirmAction(c, 4);
    expect(rpc).toHaveBeenCalledWith('staff_confirm', { p_id: 4 });
    await addAppealNote(c, 'u1', 'Parent appealed the lock');
    expect(rpc).toHaveBeenCalledWith('add_appeal_note', { p_subject: 'u1', p_note: 'Parent appealed the lock' });
  });
  it('returns null or false on server errors', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { message: 'x' } });
    expect(await accountSearch({ rpc } as never, 'ab', 'a reason here')).toBeNull();
    expect(await accountPage({ rpc } as never, 'u1', 'a reason here')).toBeNull();
    expect(await confirmAction({ rpc } as never, 1)).toBe(false);
  });
});

describe('Accounts', () => {
  const search = (q: string, reason: string) => {
    fireEvent.change(screen.getByLabelText(s.query), { target: { value: q } });
    fireEvent.change(screen.getByLabelText(s.reason), { target: { value: reason } });
    fireEvent.click(screen.getByRole('button', { name: s.search }));
  };
  it('will not search without a reason of 10 characters', () => {
    const a = actions();
    render(<Accounts {...a} />);
    search('Test', 'short');
    expect(screen.getByRole('alert').textContent).toBe(s.needReason);
    expect(a.onSearch).not.toHaveBeenCalled();
  });
  it('will not search for fewer than 2 characters', () => {
    const a = actions();
    render(<Accounts {...a} />);
    search('T', 'Looking up a report');
    expect(screen.getByRole('alert').textContent).toBe(s.needQuery);
    expect(a.onSearch).not.toHaveBeenCalled();
  });
  it('searches with the reason and lists the results', async () => {
    const a = actions();
    render(<Accounts {...a} />);
    search('Test', 'Looking up a report');
    await waitFor(() => expect(screen.getByRole('button', { name: /Test Student/ })).toBeTruthy());
    expect(a.onSearch).toHaveBeenCalledWith('Test', 'Looking up a report');
  });
  it('opening an account passes the same reason', async () => {
    const a = actions();
    render(<Accounts {...a} />);
    search('Test', 'Looking up a report');
    fireEvent.click(await screen.findByRole('button', { name: /Test Student/ }));
    await waitFor(() => expect(a.onOpenPage).toHaveBeenCalledWith('u1', 'Looking up a report'));
    expect(await screen.findByRole('heading', { name: 'Test Student' })).toBeTruthy();
  });
  it('locking needs a reason', async () => {
    const a = actions();
    render(<Accounts {...a} />);
    search('Test', 'Looking up a report');
    fireEvent.click(await screen.findByRole('button', { name: /Test Student/ }));
    await screen.findByRole('heading', { name: 'Test Student' });
    fireEvent.click(screen.getByRole('button', { name: s.lock }));
    expect(screen.getByRole('alert').textContent).toBe(s.needActionReason);
    expect(a.onLock).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText(s.actionReason), { target: { value: 'Safety concern raised' } });
    fireEvent.click(screen.getByRole('button', { name: s.lock }));
    await waitFor(() => expect(a.onLock).toHaveBeenCalledWith('u1', 'Safety concern raised', null));
  });
  it('remove and delete only ask for a second adult', async () => {
    const a = actions();
    render(<Accounts {...a} />);
    search('Test', 'Looking up a report');
    fireEvent.click(await screen.findByRole('button', { name: /Test Student/ }));
    await screen.findByRole('heading', { name: 'Test Student' });
    fireEvent.change(screen.getByLabelText(s.actionReason), { target: { value: 'Parent asked in writing' } });
    fireEvent.click(screen.getByRole('button', { name: s.askRemove }));
    await waitFor(() => expect(a.onRequest).toHaveBeenCalledWith({
      kind: 'remove_account', subject: 'u1', reason: 'Parent asked in writing', basis: null,
    }));
    expect(await screen.findByRole('status')).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe(s.waitingSecond);
  });
  it('the person who asked cannot confirm their own request', () => {
    const a = actions({
      pending: [
        { id: 1, kind: 'delete_account', subject: 'u1', subject_name: 'Test Student', reason: 'Parent asked', requested_at: '2026-12-01T00:00:00Z', mine: true },
        { id: 2, kind: 'remove_account', subject: 'u2', subject_name: 'Other', reason: 'Safety', requested_at: '2026-12-01T00:00:00Z', mine: false },
      ],
    });
    render(<Accounts {...a} />);
    const confirms = screen.getAllByRole('button', { name: s.confirm });
    expect((confirms[0] as HTMLButtonElement).disabled).toBe(true);
    expect((confirms[1] as HTMLButtonElement).disabled).toBe(false);
    expect(screen.getByText(s.yourRequest)).toBeTruthy();
  });
  it('confirming calls the server', async () => {
    const a = actions({
      pending: [{ id: 2, kind: 'remove_account', subject: 'u2', subject_name: 'Other', reason: 'Safety', requested_at: '2026-12-01T00:00:00Z', mine: false }],
    });
    render(<Accounts {...a} />);
    fireEvent.click(screen.getByRole('button', { name: s.confirm }));
    await waitFor(() => expect(a.onConfirm).toHaveBeenCalledWith(2));
  });
});
