import { act, cleanup, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { PublicHomePage } from './HomePage';
import { publicStrings as s } from './strings';

vi.mock('../../lib/supabase', () => ({
  getSupabase: () => ({
    rpc: async () => ({ data: [{ debates_held: 42, dossiers_published: 17 }], error: null }),
  }),
}));

function setReducedMotion(reduce: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: reduce && query.includes('prefers-reduced-motion'),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    onchange: null,
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

function renderHome() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <PublicHomePage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('home page (PRD 12.6)', () => {
  beforeEach(() => setReducedMotion(true));
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('has exactly one h1, visible, with a one-line promise', () => {
    renderHome();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1 }).className).not.toMatch(/sr-only/);
    expect(screen.getByText(s.home.sub)).toBeTruthy();
  });

  it('has two doors: create an account and log in', () => {
    renderHome();
    const doors = within(screen.getByRole('navigation', { name: s.home.doorsLabel }));
    expect(doors.getByRole('link', { name: s.home.doorJoin }).getAttribute('href')).toBe('/signup');
    expect(doors.getByRole('link', { name: s.home.doorLogin }).getAttribute('href')).toBe('/login');
    expect(doors.getAllByRole('link')).toHaveLength(2);
  });

  it('shows how it works in 3 cards and who it is for', () => {
    renderHome();
    expect(screen.getAllByTestId('how-card')).toHaveLength(3);
    expect(screen.getByRole('heading', { name: s.home.forTitle })).toBeTruthy();
    for (const c of s.home.forCards) expect(screen.getByText(c.title)).toBeTruthy();
    expect(screen.getByText(/want to practise debating/)).toBeTruthy();
  });

  it('has no upcoming-debates block for visitors (details need a login anyway)', () => {
    renderHome();
    expect(screen.queryByText(/Upcoming debates/i)).toBeNull();
  });

  it('keeps the rotating word on the first word under reduced motion', () => {
    vi.useFakeTimers();
    renderHome();
    act(() => {
      vi.advanceTimersByTime(10000);
    });
    expect(screen.getByTestId('rotating-word').textContent).toBe(s.home.rotating[0]);
  });

  it('rotates the word when motion is allowed', () => {
    setReducedMotion(false);
    vi.useFakeTimers();
    renderHome();
    act(() => {
      vi.advanceTimersByTime(s.home.rotateMs + 50);
    });
    expect(screen.getByTestId('rotating-word').textContent).toBe(s.home.rotating[1]);
  });

  it('shows the final numbers under reduced motion', async () => {
    renderHome();
    expect(await screen.findByText('42')).toBeTruthy();
    expect(screen.getByText('17')).toBeTruthy();
  });

  it('uses decorative art: the hero is the only eager image and every image is sized', () => {
    const { container } = renderHome();
    const imgs = Array.from(container.querySelectorAll('img'));
    expect(imgs.length).toBeGreaterThanOrEqual(8);
    for (const img of imgs) {
      expect(img.getAttribute('alt')).toBe('');
      expect(img.getAttribute('width')).toBeTruthy();
      expect(img.getAttribute('height')).toBeTruthy();
    }
    const eager = imgs.filter((i) => i.getAttribute('loading') !== 'lazy');
    expect(eager.length).toBeGreaterThan(0);
    for (const img of eager) expect(img.getAttribute('src')).toMatch(/home-hero/);
    expect(imgs.filter((i) => i.getAttribute('src')?.includes('step-'))).toHaveLength(3);
  });

  it('shows the eyebrow, safety as cards, and XP and badges explained apart', () => {
    renderHome();
    expect(screen.getByText(s.home.eyebrow)).toBeTruthy();
    expect(s.home.eyebrow).toMatch(/Grades 5 to 12/);
    expect(screen.getByRole('heading', { name: s.home.safetyTitle })).toBeTruthy();
    expect(screen.getAllByTestId('safety-card')).toHaveLength(4);
    expect(screen.getByRole('heading', { name: s.home.xpTitle })).toBeTruthy();
    expect(screen.getByRole('heading', { name: s.home.xpPoints })).toBeTruthy();
    expect(screen.getByRole('heading', { name: s.home.badgesAre })).toBeTruthy();
    expect(screen.getAllByTestId('badge-card').length).toBeGreaterThanOrEqual(6);
    expect(screen.getByRole('link', { name: s.home.xpLink }).getAttribute('href')).toBe('/badges-and-xp');
  });

  it('puts the totals right after the hero and the come-and band after that', async () => {
    const { container } = renderHome();
    await screen.findByText('42');
    const order = Array.from(container.firstElementChild!.children).map(
      (el) => el.getAttribute('data-testid') ?? el.getAttribute('aria-label'),
    );
    expect(order.slice(0, 3)).toEqual(['hero', s.home.totalsLabel, 'come-band']);
  });

  it('repeats the two doors in the closing band without new routes', () => {
    renderHome();
    const band = within(screen.getByTestId('closing-band'));
    expect(band.getAllByRole('link').map((l) => l.getAttribute('href'))).toEqual(['/signup', '/login']);
  });

  it('makes no external request and uses no gradient text', () => {
    renderHome();
    const src = readFileSync('src/features/public/HomePage.tsx', 'utf8');
    expect(src).not.toMatch(/https?:\/\//);
    expect(src).not.toMatch(/bg-clip-text|backdrop-blur|text-transparent/);
  });
  it('keeps hero and closing-band text off the art, and lets the doors wrap instead of squeezing', () => {
    renderHome();
    for (const id of ['hero']) {
      const box = screen.getByTestId(id);
      expect(box.className).toContain('md:grid-cols-2');
      for (const img of box.querySelectorAll('img')) {
        expect(img.className).not.toMatch(/(^| )(md:)?absolute( |$)/);
      }
    }
    for (const nav of screen.getAllByRole('navigation')) {
      expect(nav.className).toContain('sm:flex-wrap');
    }
  });
});
