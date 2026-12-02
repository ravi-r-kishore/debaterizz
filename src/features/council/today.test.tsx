import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { DecisionsView, TodayView, ageText } from './TodayView';
import { parseToday } from './today';

afterEach(cleanup);
const wrap = (el: JSX.Element) => render(<MemoryRouter>{el}</MemoryRouter>);

const data = parseToday({
  queue_count: 3,
  oldest_hours: 150,
  overdue_count: 2,
  reports_open: 1,
  debates_need_roster: 1,
  codes_expiring: 4,
  active_members: ['Asha', 'Ben'],
  away_members: [{ name: 'Chitra', until: '2026-12-10' }],
});

describe('Today', () => {
  it('parses oddly shaped answers as zeros and empty lists', () => {
    const t = parseToday({ queue_count: 'many', active_members: 'x', away_members: null });
    expect(t.queueCount).toBe(0);
    expect(t.active).toEqual([]);
    expect(t.away).toEqual([]);
  });
  it('words ages', () => {
    expect([0, 5, 47, 48, 150].map(ageText)).toEqual(['under an hour', '5 hours', '47 hours', '2 days', '6 days']);
  });
  it('shows a card each with one button, the overdue note and cover', () => {
    wrap(<TodayView data={data} onAway={vi.fn()} error={false} />);
    expect(screen.getAllByRole('link', { name: 'Open' })).toHaveLength(4);
    expect(screen.getByText('Oldest has waited 6 days')).toBeTruthy();
    expect(screen.getByText(/2 items have waited more than 5 days/)).toBeTruthy();
    expect(screen.getByText('Active now: Asha, Ben')).toBeTruthy();
    expect(screen.getByText('Chitra is away until 2026-12-10')).toBeTruthy();
  });
  it('shows nothing-waiting and no overdue note for an empty queue', () => {
    wrap(<TodayView data={parseToday({})} onAway={vi.fn()} error={false} />);
    expect(screen.getByText('Nothing is waiting.')).toBeTruthy();
    expect(screen.queryByText(/more than 5 days/)).toBeNull();
    expect(screen.getByText('Nobody is marked active right now.')).toBeTruthy();
  });
  it('sets and clears the away date', () => {
    const onAway = vi.fn();
    wrap(<TodayView data={data} onAway={onAway} error={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'I am back' }));
    expect(onAway).toHaveBeenLastCalledWith(null);
    fireEvent.change(screen.getByLabelText('I am away until'), { target: { value: '2026-12-20' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save my away date' }));
    expect(onAway).toHaveBeenLastCalledWith('2026-12-20');
  });
  it('shows a plain error', () => {
    wrap(<TodayView data={data} onAway={vi.fn()} error />);
    expect(screen.getByRole('alert')).toBeTruthy();
  });
});

describe('My decisions', () => {
  it('lists decisions without any ranking', () => {
    wrap(
      <DecisionsView
        items={[{ id: '1', type: 'motion', title: 'Ban homework', state: 'approved', decidedAt: '2026-12-01T10:00:00Z' }]}
      />,
    );
    expect(screen.getByText('Ban homework')).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/rank|leaderboard|top/i);
  });
  it('has a friendly empty state', () => {
    wrap(<DecisionsView items={[]} />);
    expect(screen.getByText(/not decided anything/)).toBeTruthy();
  });
});
