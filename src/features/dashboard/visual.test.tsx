import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Dashboard } from './Dashboard';
import { DebateList } from '../debates/DebateViews';
import { ResourceLibrary } from '../resources/ResourceLibrary';
import { defaultFilters } from '../resources/resources';
import { TopicList } from '../topics/TopicList';
import { TopicDetailView } from '../topics/TopicDetailView';

afterEach(cleanup);
const wrap = (el: JSX.Element) => render(<MemoryRouter>{el}</MemoryRouter>);
const row = (o = {}) => ({
  id: 'd1',
  motion_text: 'This house would ban homework',
  starts_at: '2027-01-10T10:30:00Z',
  status: 'open' as const,
  judges_needed: 2,
  speaker_seats_left: 4,
  total: 2,
  ...o,
});

describe('T-136 dashboard', () => {
  it('uses cards and a todo list with no bullets', () => {
    const { container } = wrap(
      <Dashboard nextDebate={{ id: 'd1', startsAt: '2026-12-10T10:00:00Z', motion: 'M' }} xp={5} streakWeeks={1} />,
    );
    expect(container.querySelectorAll('.shadow-card').length).toBeGreaterThanOrEqual(3);
    expect(container.querySelector('ul.list-disc')).toBeNull();
  });
  it('has a badges card that lists the real badges, each named in words (T-183)', () => {
    const badges = [
      { id: 'weekly-champion', name: 'Weekly Champion', description: 'Top team.', earned: false },
      { id: 'audience-favourite', name: 'Audience Favourite', description: 'Best speaker.', earned: true },
    ];
    const { container } = wrap(<Dashboard nextDebate={null} xp={0} streakWeeks={0} badges={badges} />);
    const region = screen.getByRole('region', { name: 'Your badges' });
    for (const name of ['Weekly Champion', 'Audience Favourite']) expect(within(region).getByText(name)).toBeTruthy();
    expect(container.querySelector('ul.list-disc')).toBeNull();
  });
  it('empty state has a next action', () => {
    wrap(<Dashboard nextDebate={null} xp={0} streakWeeks={0} />);
    expect(screen.getByRole('link', { name: 'Browse debates' }).getAttribute('href')).toBe('/debates');
  });
});

describe('T-136 debates list', () => {
  it('shows a pulsing dot plus the word Live', () => {
    wrap(<DebateList items={[row({ status: 'live' })]} filter="live" page={1} onFilter={() => {}} onPage={() => {}} />);
    expect(within(screen.getByRole('listitem')).getByText('Live')).toBeTruthy();
    expect(document.querySelector('.motion-safe\\:animate-pulse')).toBeTruthy();
  });
  it('search narrows the cards', () => {
    wrap(
      <DebateList
        items={[row(), row({ id: 'd2', motion_text: 'This house would eat cake' })]}
        filter="upcoming"
        page={1}
        onFilter={() => {}}
        onPage={() => {}}
      />,
    );
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search debates' }), { target: { value: 'cake' } });
    expect(screen.queryByText('This house would ban homework')).toBeNull();
    expect(screen.getByText('This house would eat cake')).toBeTruthy();
  });
  it('filter chips show a tick when pressed', () => {
    wrap(<DebateList items={[]} filter="past" page={1} onFilter={() => {}} onPage={() => {}} />);
    expect(screen.getByRole('button', { name: 'Past' }).querySelector('svg')).toBeTruthy();
  });
  it('empty state offers a next action', () => {
    wrap(<DebateList items={[]} filter="past" page={1} onFilter={() => {}} onPage={() => {}} />);
    expect(screen.getByRole('link', { name: 'Explore topics' }).getAttribute('href')).toBe('/topics');
  });
});

describe('T-136 topics and resources', () => {
  it('topic categories are chips with a tick when pressed', () => {
    wrap(
      <TopicList topics={[]} total={0} page={1} category="Ethics" search="" categories={['Ethics']} onChange={vi.fn()} />,
    );
    const chip = screen.getByRole('button', { name: 'Ethics' });
    expect(chip.getAttribute('aria-pressed')).toBe('true');
    expect(chip.querySelector('svg')).toBeTruthy();
  });
  it('empty topics list offers to propose a motion', () => {
    wrap(
      <TopicList topics={[]} total={0} page={1} category={null} search="" categories={[]} onChange={() => {}} />,
    );
    expect(screen.getAllByRole('link', { name: /propose/i }).length).toBeGreaterThan(1);
  });
  it('a point expands, and its source is a chip link', () => {
    wrap(
      <TopicDetailView
        topic={{
          id: 't',
          text: 'M',
          category: null,
          context: null,
          points: [
            { id: 'p', side: 'prop', point: 'Point A', counterpoint: 'Counter', sourceLabel: 'BBC', sourceUrl: 'https://example.invalid/x' },
          ],
        }}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Point A' }));
    expect(screen.getByText('Counter')).toBeTruthy();
    expect(document.querySelector('a.rounded-full')).toBeTruthy();
  });
  it('resource filters are kit chips; empty state has a next action', () => {
    wrap(
      <ResourceLibrary items={[]} total={0} filters={{ ...defaultFilters, format: 'guide' }} topics={[]} onChange={() => {}} />,
    );
    expect(screen.getByRole('button', { name: 'Guide' }).querySelector('svg')).toBeTruthy();
    expect(screen.getAllByRole('link', { name: /share a resource/i }).length).toBeGreaterThan(1);
  });
});
