import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Dashboard } from '../dashboard/Dashboard';
import { BadgeGallery } from './BadgeGallery';
import type { BadgeRow } from './api';

afterEach(cleanup);

const rows: BadgeRow[] = [
  { id: 'weekly-champion', name: 'Weekly Champion', description: 'Top team.', earned: true },
  { id: 'audience-favourite', name: 'Audience Favourite', description: 'Best speaker.', earned: false },
];

function tiles(root: HTMLElement) {
  return Array.from(root.querySelectorAll('li')).map((li) => li.textContent);
}

describe('one badge list (T-183)', () => {
  it('the dashboard and the gallery show the same names and the same earned words', () => {
    const { container: gallery } = render(<BadgeGallery badges={rows} />);
    const galleryTiles = tiles(gallery);
    cleanup();
    render(
      <MemoryRouter>
        <Dashboard nextDebate={null} xp={0} streakWeeks={0} badges={rows} />
      </MemoryRouter>,
    );
    const region = screen.getByRole('region', { name: 'Your badges' });
    expect(tiles(region)).toEqual(galleryTiles);
    expect(within(region).getByText('Earned')).toBeTruthy();
    expect(within(region).getByText('Not yet')).toBeTruthy();
  });
  it('never shows the old hard-coded badges', () => {
    render(
      <MemoryRouter>
        <Dashboard nextDebate={null} xp={0} streakWeeks={0} badges={rows} />
      </MemoryRouter>,
    );
    for (const old of ['First speech', 'Rebuttal', 'Streak']) expect(screen.queryByText(old)).toBeNull();
  });
});
