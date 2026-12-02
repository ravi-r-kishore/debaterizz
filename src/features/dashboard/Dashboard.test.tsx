import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Dashboard } from './Dashboard';

afterEach(cleanup);
const wrap = (el: JSX.Element) => render(<MemoryRouter>{el}</MemoryRouter>);

describe('Dashboard', () => {
  it('shows the next debate first, then progress, then things to do', () => {
    wrap(
      <Dashboard
        nextDebate={{
          id: 'd1',
          startsAt: '2026-12-10T10:00:00Z',
          motion: 'This house would ban homework',
        }}
        xp={120}
        streakWeeks={2}
      />,
    );
    const headings = screen.getAllByRole('heading').map((h) => h.textContent);
    expect(headings).toEqual([
      'Your dashboard',
      'Next debate',
      'Your progress',
      'Things for you to do',
    ]);
    expect(screen.getByText('This house would ban homework')).toBeTruthy();
    expect(screen.getByText('120')).toBeTruthy();
    expect(screen.getByText('2 weeks')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'See details' }).getAttribute('href')).toBe(
      '/debates/d1',
    );
  });
  it('is kind when there is nothing yet, and has no unread badges', () => {
    const { container } = wrap(<Dashboard nextDebate={null} xp={0} streakWeeks={0} />);
    expect(screen.getByText(/No debate is scheduled/)).toBeTruthy();
    expect(screen.getByText(/start your streak/)).toBeTruthy();
    expect(container.textContent).not.toMatch(/unread|lost your streak/i);
  });
});
