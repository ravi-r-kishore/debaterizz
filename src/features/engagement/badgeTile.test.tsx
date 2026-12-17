import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Dashboard } from '../dashboard/Dashboard';
import { BadgeGallery } from './BadgeGallery';
import type { BadgeRow } from './api';

afterEach(cleanup);

const rows: BadgeRow[] = [
  { id: 'audience-favourite', name: 'Crowd Pick', description: 'Best speaker.', earned: false },
  { id: 'first-mic', name: 'First Mic', description: 'First speech.', earned: true },
];

/** Each tile's accessible name (badge name) and its earned word, ignoring the gallery's extra how-to line. */
function tiles(root: HTMLElement) {
  return Array.from(root.querySelectorAll('li button')).map(
    (b) => `${b.getAttribute('aria-label')} ${b.textContent?.match(/Earned|Not yet/)?.[0]}`,
  );
}

describe('one badge list (T-183)', () => {
  it('the dashboard and the gallery show the same names and the same earned words', () => {
    const { container: gallery } = render(
      <MemoryRouter>
        <BadgeGallery badges={rows} />
      </MemoryRouter>,
    );
    const galleryTiles = tiles(gallery);
    cleanup();
    render(
      <MemoryRouter>
        <Dashboard nextDebate={null} xp={0} streakWeeks={0} badges={rows} />
      </MemoryRouter>,
    );
    const region = screen.getByRole('region', { name: 'My badges' });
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
  it('shows badges in catalogue order, with art, and greys the locked ones', () => {
    const { container } = render(
      <MemoryRouter>
        <BadgeGallery badges={rows} />
      </MemoryRouter>,
    );
    expect(tiles(container)[0]).toContain('First Mic');
    expect(tiles(container)[0]).toContain('Earned');
    const imgs = container.querySelectorAll('img');
    expect(imgs[0].getAttribute('src')).toBe('/images/badge-first-mic.webp');
    expect(imgs[0].className).not.toContain('grayscale');
    expect(imgs[1].className).toContain('grayscale');
  });
  it('opens a badge up close with the reveal animation and how to earn it', () => {
    render(
      <MemoryRouter>
        <BadgeGallery badges={rows} />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: /Crowd Pick/ }));
    const dialog = screen.getByRole('dialog', { name: 'Crowd Pick' });
    expect(dialog.querySelector('img.badge-reveal')).toBeTruthy();
    expect(within(dialog).getByText(/audience rates you the top speaker/)).toBeTruthy();
  });
});
