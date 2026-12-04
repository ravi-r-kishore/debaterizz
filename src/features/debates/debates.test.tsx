import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DebateDetail, DebateList } from './DebateViews';
import { filterFromParams, pageFromParams, type DebateRow, type RosterEntry } from './list';

afterEach(cleanup);

const row = (o: Partial<DebateRow> = {}): DebateRow => ({
  id: 'd1', motion_text: 'This house tests things', starts_at: '2027-01-10T10:30:00Z', status: 'open',
  judges_needed: 2, speaker_seats_left: 4, total: 1, ...o,
});
const wrap = (ui: React.ReactElement) => render(<MemoryRouter>{ui}</MemoryRouter>);

describe('debate list', () => {
  it('shows status, time in IST, seats left and a details link', () => {
    wrap(<DebateList items={[row()]} filter="upcoming" page={1} onFilter={() => {}} onPage={() => {}} />);
    expect(screen.getByText('Sign-ups open')).toBeTruthy();
    expect(screen.getByText(/4 speaker seats left/)).toBeTruthy();
    expect(screen.getByText(/4:00/)).toBeTruthy();
    expect(screen.getByRole('link', { name: /See details/ }).getAttribute('href')).toBe('/debates/d1');
  });
  it('each card has a decorative, sized, lazy cover and links by the motion title', () => {
    const { container } = wrap(<DebateList items={[row()]} filter="upcoming" page={1} onFilter={() => {}} onPage={() => {}} />);
    const img = container.querySelector('li img');
    expect(img?.getAttribute('alt')).toBe('');
    expect(img?.getAttribute('width')).not.toBeNull();
    expect(img?.getAttribute('loading')).toBe('lazy');
    expect(screen.getByRole('link', { name: /This house tests things/ })).toBeTruthy();
  });
  it('filter chips are toggle buttons and call back', () => {
    const onFilter = vi.fn();
    wrap(<DebateList items={[]} filter="upcoming" page={1} onFilter={onFilter} onPage={() => {}} />);
    expect(screen.getByRole('button', { name: 'Upcoming' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Past' }));
    expect(onFilter).toHaveBeenCalledWith('past');
    expect(screen.getByText('No upcoming debates yet. Check back soon.')).toBeTruthy();
  });
  it('ignores unknown filters and page numbers in the URL', () => {
    expect(filterFromParams(new URLSearchParams('filter=drop'))).toBe('upcoming');
    expect(filterFromParams(new URLSearchParams('filter=live'))).toBe('live');
    expect(pageFromParams(new URLSearchParams('page=-4'))).toBe(1);
    expect(pageFromParams(new URLSearchParams('page=3'))).toBe(3);
  });
});

describe('debate detail', () => {
  const roster: RosterEntry[] = [
    { user_id: 'a', display_name: 'Asha', role: 'speaker', side: 'prop', position: 1 },
    { user_id: 'b', display_name: 'Ben', role: 'judge', side: null, position: null },
  ];
  const debate = { id: 'd1', motion_text: 'M', starts_at: '2027-01-10T10:30:00Z', status: 'open' as const, judges_needed: 2 };

  it('shows seats with names, open seats, and judges', () => {
    wrap(<DebateDetail debate={debate} roster={roster} mine={null} viewerRole="student" onApply={() => {}} onWithdraw={() => {}} />);
    expect(screen.getByText(/Prop 1:/).parentElement?.textContent).toContain('Asha');
    expect(screen.getByText(/Opp 3:/).parentElement?.textContent).toContain('Open');
    expect(screen.getByText(/Ben/)).toBeTruthy();
  });
  it('students see speaker and watch buttons; mentors see judge only', () => {
    const onApply = vi.fn();
    const { unmount } = wrap(<DebateDetail debate={debate} roster={[]} mine={null} viewerRole="student" onApply={onApply} onWithdraw={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Speak for Opposition' }));
    expect(onApply).toHaveBeenCalledWith('speaker', 'opp');
    expect(screen.queryByRole('button', { name: /Judge this debate/ })).toBeNull();
    unmount();
    wrap(<DebateDetail debate={debate} roster={[]} mine={null} viewerRole="mentor" onApply={onApply} onWithdraw={() => {}} />);
    expect(screen.getByRole('button', { name: 'Judge this debate' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Watch' })).toBeNull();
  });
  it('shows own sign-up and withdraw; no buttons when closed; no sign-up for visitors', () => {
    const mine = { kind: 'speaker' as const, preferred_side: 'prop' as const, status: 'requested' as const };
    const { unmount } = wrap(<DebateDetail debate={debate} roster={[]} mine={mine} viewerRole="student" onApply={() => {}} onWithdraw={() => {}} />);
    expect(screen.getByText(/You signed up as: Speaker/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Withdraw my sign-up' })).toBeTruthy();
    unmount();
    const { unmount: u2 } = wrap(<DebateDetail debate={{ ...debate, status: 'finished' }} roster={[]} mine={null} viewerRole="student" onApply={() => {}} onWithdraw={() => {}} />);
    expect(screen.getByText('Sign-ups are closed for this debate.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Watch' })).toBeNull();
    u2();
    wrap(<DebateDetail debate={debate} roster={[]} mine={null} viewerRole={null} onApply={() => {}} onWithdraw={() => {}} />);
    expect(screen.queryByText('Take part')).toBeNull();
  });
});

describe('DebateList for mentors', () => {
  it('says the mentor is not on a roster yet', () => {
    render(<MemoryRouter><DebateList items={[]} filter="upcoming" page={1} onFilter={() => {}} onPage={() => {}} isMentor /></MemoryRouter>);
    expect(screen.getByText('You are not on a debate roster yet.')).toBeTruthy();
  });
});
