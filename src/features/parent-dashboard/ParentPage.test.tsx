import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ParentPage } from './ParentPage';
import { parentStrings as s } from './strings';
import { menuItems } from '../shell/nav';

afterEach(cleanup);

const row = (id: string, name: string) => ({
  child_id: id,
  display_name: name,
  grade: 7,
  status: 'active',
  consent: { account: true, chat: false, leaderboard: false, photo: false, email_reminders: true, council: false },
  consented_at: null,
  revoked_at: null,
});

function fakeDb(rows: unknown[] = [row('c1', 'Fake One')]) {
  const rpc = vi.fn(async (...call: [name: string, args?: unknown]) => {
    const name = call[0];
    if (name === 'parent_children') return { data: rows, error: null };
    if (name === 'parent_child_xp') return { data: [{ kind: 'debate', points: 10, at: '2026-12-01T10:00:00Z' }], error: null };
    if (name === 'save_consent') return { data: 'ok', error: null };
    if (name === 'parent_export_child') return { data: { child: 'x', markdown: '# hi' }, error: null };
    if (name === 'parent_delete_child') return { data: null, error: null };
    return { data: null, error: { code: 'x' } };
  });
  return { rpc } as unknown as Parameters<typeof ParentPage>[0]['db'] & { rpc: typeof rpc };
}

describe('T-140 parent page', () => {
  it('shows only the children the server returns, and asks for nothing else', async () => {
    const db = fakeDb([row('c1', 'Fake One'), row('c2', 'Fake Two')]);
    render(<MemoryRouter><ParentPage db={db} download={() => {}} /></MemoryRouter>);
    await screen.findByRole('heading', { name: 'Fake One' });
    expect(screen.getByRole('heading', { name: 'Fake Two' })).toBeTruthy();
    const called = new Set(db.rpc.mock.calls.map((c) => c[0]));
    // weekly_invite_on reads the parent's own email setting only (UX review), nothing about the child.
    expect([...called].every((n) => ['parent_children', 'parent_child_xp', 'weekly_invite_on'].includes(n as string))).toBe(true);
  });
  it('shows points history only, with no activity trail', async () => {
    render(<MemoryRouter><ParentPage db={fakeDb()} download={() => {}} /></MemoryRouter>);
    await screen.findByText(s.xpTitle);
    expect(screen.getByText(s.xpNote)).toBeTruthy();
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(1);
    expect(items[0]!.textContent).toMatch(/^debate\+10/);
    expect(document.body.textContent).not.toMatch(/last seen|ip address|activity log/i);
  });
  it('a switch saves the full scope and keeps the other choices', async () => {
    const db = fakeDb();
    render(<MemoryRouter><ParentPage db={db} download={() => {}} /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('switch', { name: 'Chat' }));
    await waitFor(() => expect(db.rpc).toHaveBeenCalledWith('save_consent', expect.anything()));
    const args = db.rpc.mock.calls.find((c) => c[0] === 'save_consent')![1] as { p_scope: Record<string, boolean> };
    expect(args.p_scope.chat).toBe(true);
    expect(args.p_scope.email_reminders).toBe(true);
    expect(args.p_scope.account).toBe(true);
  });
  it('export builds the zip and hands it to the download', async () => {
    const download = vi.fn();
    render(<MemoryRouter><ParentPage db={fakeDb()} download={download} /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: s.exportButton }));
    await waitFor(() => expect(download).toHaveBeenCalled());
    expect(download.mock.calls[0]![0]).toBeInstanceOf(Uint8Array);
  });
  it('delete only runs after the confirm step with the word DELETE', async () => {
    const db = fakeDb();
    render(<MemoryRouter><ParentPage db={db} download={() => {}} /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: s.deleteButton }));
    expect(db.rpc.mock.calls.some((c) => c[0] === 'parent_delete_child')).toBe(false);
    fireEvent.change(screen.getByLabelText(s.deleteTypeLabel), { target: { value: 'DELETE' } });
    fireEvent.click(screen.getByRole('button', { name: s.deleteConfirmButton }));
    await waitFor(() =>
      expect(db.rpc).toHaveBeenCalledWith('parent_delete_child', { p_child: 'c1', p_confirm: 'DELETE' }),
    );
  });
  it('is in the parent menu and nobody else’s', () => {
    expect(menuItems('parent').map((i) => i.to)).toContain('/parent');
    expect(menuItems('student').map((i) => i.to)).not.toContain('/parent');
  });
});
