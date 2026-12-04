import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { loadBadges, loadLeaderboard, loadMyProgress, freezeThisWeek } from './api';
import { BadgeGallery } from './BadgeGallery';
import { Leaderboard } from './Leaderboard';
import { FreezeCard } from './FreezeCard';
import { engagementStrings as s } from './strings';

afterEach(cleanup);

describe('api', () => {
  it('maps the badge gallery rows', async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: [{ id: 'a', name: 'A', description: 'd', earned: true, awarded_at: '2026-01-01T00:00:00Z' }],
      error: null,
    });
    const rows = await loadBadges({ rpc } as never);
    expect(rpc).toHaveBeenCalledWith('badge_gallery');
    expect(rows).toEqual([{ id: 'a', name: 'A', description: 'd', earned: true }]);
  });
  it('maps leaderboard rows to name, xp and badges only', async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: [{ name: 'Asha', xp: 12, badges: 2, photo_url: 'x', real_name: 'y' }],
      error: null,
    });
    const rows = await loadLeaderboard({ rpc } as never, 'week');
    expect(rpc).toHaveBeenCalledWith('leaderboard', { p_scope: 'week' });
    expect(rows).toEqual([{ name: 'Asha', xp: 12, badges: 2 }]);
  });
  it('throws on a server error', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { message: 'x' } });
    await expect(loadBadges({ rpc } as never)).rejects.toBeTruthy();
    await expect(loadLeaderboard({ rpc } as never, 'global')).rejects.toBeTruthy();
  });
  it('sums XP and reads the streak', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: 3, error: null });
    const from = vi.fn().mockReturnValue({
      select: vi.fn().mockResolvedValue({ data: [{ points: 10 }, { points: 5 }], error: null }),
    });
    expect(await loadMyProgress({ rpc, from } as never)).toEqual({ xp: 15, streakWeeks: 3 });
    expect(rpc).toHaveBeenCalledWith('my_streak');
  });
  it('calls the freeze function', async () => {
    const rpc = vi.fn().mockResolvedValue({ error: null });
    expect(await freezeThisWeek({ rpc } as never)).toBe(true);
    expect(rpc).toHaveBeenCalledWith('set_exam_week_freeze');
    expect(await freezeThisWeek({ rpc: vi.fn().mockResolvedValue({ error: { message: 'x' } }) } as never)).toBe(false);
  });
});

describe('BadgeGallery', () => {
  const rows = [
    { id: 'a', name: 'Weekly Champion', description: 'Top team.', earned: true },
    { id: 'b', name: 'Audience Favourite', description: 'Best speaker.', earned: false },
  ];
  it('shows earned and locked badges with words, not only looks', () => {
    render(<BadgeGallery badges={rows} />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(s.badges.title);
    expect(screen.getByText(s.badges.earned)).toBeTruthy();
    expect(screen.getByText(s.badges.locked)).toBeTruthy();
    expect(screen.getByText('Best speaker.')).toBeTruthy();
  });
  it('shows an encouraging empty state', () => {
    render(<BadgeGallery badges={[]} />);
    expect(screen.getByText(s.badges.none)).toBeTruthy();
  });
});

describe('Leaderboard', () => {
  it('lists display names, XP and badge counts, with no images', () => {
    const { container } = render(
      <Leaderboard scope="global" onScope={vi.fn()} rows={[{ name: 'Asha', xp: 40, badges: 1 }]} />,
    );
    expect(screen.getByText('Asha')).toBeTruthy();
    expect(screen.getByText('40')).toBeTruthy();
    expect(container.querySelector('img')).toBeNull();
  });
  it('switches between Global and This week', () => {
    const onScope = vi.fn();
    render(<Leaderboard scope="global" onScope={onScope} rows={[]} />);
    fireEvent.click(screen.getByRole('button', { name: s.board.week }));
    expect(onScope).toHaveBeenCalledWith('week');
    expect(screen.getByRole('button', { name: s.board.global }).getAttribute('aria-pressed')).toBe('true');
  });
  it('explains an empty board without blame', () => {
    render(<Leaderboard scope="week" onScope={vi.fn()} rows={[]} />);
    expect(screen.getByText(s.board.empty)).toBeTruthy();
  });
});

describe('FreezeCard', () => {
  it('freezes with one tap and confirms kindly', async () => {
    const onFreeze = vi.fn().mockResolvedValue(true);
    render(<FreezeCard onFreeze={onFreeze} />);
    fireEvent.click(screen.getByRole('button', { name: s.freeze.button }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe(s.freeze.done));
    expect(onFreeze).toHaveBeenCalledOnce();
  });
  it('shows a retry message on failure', async () => {
    render(<FreezeCard onFreeze={vi.fn().mockResolvedValue(false)} />);
    fireEvent.click(screen.getByRole('button', { name: s.freeze.button }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(s.freeze.failed));
  });
});

describe('copy', () => {
  it('never shames about streaks', () => {
    const all = JSON.stringify([s, s.streakLine(0), s.streakLine(1), s.streakLine(5)]);
    expect(all).not.toMatch(/\b(lost|lose|losing|broke|broken|failed to keep|missed|behind)\b/i);
  });
});

describe('routes', () => {
  it('pages render inside a router', async () => {
    const { EngagementLinks } = await import('./EngagementLinks');
    render(
      <MemoryRouter>
        <EngagementLinks />
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: s.links.badges }).getAttribute('href')).toBe('/me/badges');
    expect(screen.getByRole('link', { name: s.links.leaderboard }).getAttribute('href')).toBe('/leaderboard');
  });
});
