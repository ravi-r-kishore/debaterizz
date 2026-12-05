import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { WeeklyInviteCard } from './WeeklyInviteCard';
import { setWeeklyInvite } from './weeklyInvite';

afterEach(cleanup);

describe('setWeeklyInvite', () => {
  it('calls the right server function and reports failure', async () => {
    const rpc = vi.fn().mockResolvedValue({ error: null });
    const db = { rpc } as never;
    expect(await setWeeklyInvite(db, false)).toBe(true);
    expect(rpc).toHaveBeenCalledWith('unsubscribe_weekly_invite');
    expect(await setWeeklyInvite(db, true)).toBe(true);
    expect(rpc).toHaveBeenCalledWith('resubscribe_weekly_invite');
    rpc.mockResolvedValue({ error: { code: '42501' } });
    expect(await setWeeklyInvite(db, true)).toBe(false);
  });
});

describe('WeeklyInviteCard', () => {
  const rpcWith = (on: boolean | null, fail = false) =>
    vi.fn((name: string) =>
      Promise.resolve(
        name === 'weekly_invite_on'
          ? on === null
            ? { data: null, error: { code: '42883' } }
            : { data: on, error: null }
          : { error: fail ? { code: 'x' } : null },
      ),
    );

  it('UX review: shows the current state and only one action', async () => {
    render(<WeeklyInviteCard db={{ rpc: rpcWith(false) } as never} />);
    await waitFor(() => expect(screen.getByRole('button', { name: /start/i })).toBeTruthy());
    expect(screen.queryByRole('button', { name: /stop/i })).toBeNull();
    expect(screen.getByText('Stopped')).toBeTruthy();
  });
  it('stops and restarts the weekly invite, saying what happened', async () => {
    render(<WeeklyInviteCard db={{ rpc: rpcWith(true) } as never} />);
    fireEvent.click(await screen.findByRole('button', { name: /stop/i }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toMatch(/stopped/i));
    fireEvent.click(screen.getByRole('button', { name: /start/i }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toMatch(/back on/i));
  });
  it('assumes on when the state cannot be read', async () => {
    render(<WeeklyInviteCard db={{ rpc: rpcWith(null) } as never} />);
    expect(await screen.findByRole('button', { name: /stop/i })).toBeTruthy();
  });
  it('shows a kind error when it fails', async () => {
    render(<WeeklyInviteCard db={{ rpc: rpcWith(true, true) } as never} />);
    fireEvent.click(await screen.findByRole('button', { name: /stop/i }));
    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy());
  });
});
