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
  it('stops and restarts the weekly invite, saying what happened', async () => {
    const rpc = vi.fn().mockResolvedValue({ error: null });
    render(<WeeklyInviteCard db={{ rpc } as never} />);
    fireEvent.click(screen.getByRole('button', { name: /stop/i }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toMatch(/stopped/i));
    fireEvent.click(screen.getByRole('button', { name: /start/i }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toMatch(/back on/i));
  });
  it('shows a kind error when it fails', async () => {
    const rpc = vi.fn().mockResolvedValue({ error: { code: 'x' } });
    render(<WeeklyInviteCard db={{ rpc } as never} />);
    fireEvent.click(screen.getByRole('button', { name: /stop/i }));
    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy());
  });
});
