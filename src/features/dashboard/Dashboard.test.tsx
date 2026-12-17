import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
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
      'Dashboard',
      'Next debate',
      'My progress',
      'My badges',
      'Things you can do next',
    ]);
    expect(screen.getByText('Student')).toBeTruthy();
    expect(screen.getByText('This house would ban homework')).toBeTruthy();
    expect(screen.getByText('120')).toBeTruthy();
    expect(screen.getByText('2 weeks')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'See details' }).getAttribute('href')).toBe(
      '/debates/d1',
    );
  });
  it('explains XP and the weekly streak from the (i) buttons', () => {
    wrap(<Dashboard nextDebate={null} xp={0} streakWeeks={0} />);
    fireEvent.click(screen.getByRole('button', { name: 'How to earn XP' }));
    expect(screen.getByRole('tooltip').textContent).toMatch(/speak \(\+20\)/);
    fireEvent.click(screen.getByRole('button', { name: 'How to earn XP' }));
    fireEvent.focus(screen.getByRole('button', { name: 'How the weekly streak works' }));
    expect(screen.getByRole('tooltip').textContent).toMatch(/every week/);
  });
  it('shows See all badges and Leaderboard as outlined buttons', () => {
    wrap(<Dashboard nextDebate={null} xp={0} streakWeeks={0} />);
    for (const name of ['See all badges', 'Leaderboard']) {
      expect(screen.getByRole('link', { name }).className).toContain('rounded-full');
      expect(screen.getByRole('link', { name }).className).toContain('border-border');
    }
  });
  it('is kind when there is nothing yet, and has no unread badges', () => {
    const { container } = wrap(<Dashboard nextDebate={null} xp={0} streakWeeks={0} />);
    expect(screen.getByText(/No debate is scheduled/)).toBeTruthy();
    expect(screen.getByText(/start your streak/)).toBeTruthy();
    expect(container.textContent).not.toMatch(/unread|lost your streak/i);
  });
  it('UX review: the next debate time is in IST and labelled, like the Debates page', () => {
    wrap(<Dashboard nextDebate={{ id: 'd1', startsAt: '2026-12-10T14:47:00Z', motion: 'THW test' }} xp={0} streakWeeks={0} />);
    const time = document.querySelector('time')!;
    expect(time.textContent).toMatch(/8:17\s?pm IST$/i);
  });
  it('UX review: parents see their children link, not XP, streak or badges', () => {
    wrap(<Dashboard nextDebate={null} xp={0} streakWeeks={0} isParent />);
    expect(screen.getByRole('link', { name: /children/ })).toBeTruthy();
    expect(screen.queryByText('XP')).toBeNull();
    expect(screen.queryByText('Badges to earn')).toBeNull();
  });
  it('live check: a parent with a child waiting for consent sees it on the dashboard', () => {
    wrap(<Dashboard nextDebate={null} xp={0} streakWeeks={0} isParent waitingForConsent={['Test Waiting']} />);
    const note = screen.getByRole('status');
    expect(note.textContent).toContain('Test Waiting');
    expect(screen.getByRole('link', { name: 'Give consent' }).getAttribute('href')).toBe('/parent');
    cleanup();
    wrap(<Dashboard nextDebate={null} xp={0} streakWeeks={0} isParent />);
    expect(screen.queryByRole('link', { name: 'Give consent' })).toBeNull();
  });
});
