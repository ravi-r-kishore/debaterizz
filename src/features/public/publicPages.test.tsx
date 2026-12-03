import { cleanup, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AboutPage,
  ConductPage,
  ContactPage,
  HelpPage,
  HowItWorksPage,
  PrivacyPage,
  TermsPage,
} from './pages';
import { headingId, headingsOf } from './markdown';
import { ErrorBoundary } from '../shell/ErrorBoundary';
import { publicStrings as s } from './strings';

vi.mock('../../lib/supabase', () => ({ getSupabase: () => ({}) }));

function wrap(node: React.ReactNode) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>{node}</MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(cleanup);

describe('public pages', () => {
  const pages = {
    about: AboutPage,
    how: HowItWorksPage,
    help: HelpPage,
    contact: ContactPage,
    terms: TermsPage,
    privacy: PrivacyPage,
    conduct: ConductPage,
  };
  for (const [name, Page] of Object.entries(pages)) {
    it(`${name} has one h1 and headings that never skip a level`, () => {
      const { container } = wrap(<Page />);
      expect(container.querySelectorAll('h1')).toHaveLength(1);
      let last = 1;
      for (const h of container.querySelectorAll('h1,h2,h3,h4')) {
        const level = Number(h.tagName[1]);
        expect(level - last).toBeLessThanOrEqual(1);
        last = level;
      }
    });
  }
});

describe('legal pages', () => {
  for (const [name, Page] of [
    ['terms', TermsPage],
    ['privacy', PrivacyPage],
    ['conduct', ConductPage],
  ] as const) {
    it(`${name} has a clickable table of contents, a date, the draft banner and the reading width`, () => {
      const { container } = wrap(<Page />);
      const toc = screen.getByRole('navigation', { name: s.legal.tocLabel });
      const links = within(toc).getAllByRole('link');
      expect(links.length).toBeGreaterThan(0);
      for (const a of links) {
        const id = a.getAttribute('href')?.replace('#', '') ?? '';
        expect(container.querySelector(`h2[id="${id}"]`)).not.toBeNull();
      }
      expect(screen.getByText(new RegExp(s.legal.lastUpdated))).toBeTruthy();
      expect(screen.getByRole('note').textContent).toContain('DRAFT');
      expect((container.firstChild as HTMLElement).className).toContain('max-w-reading');
    });
  }

  it('makes stable ids from headings', () => {
    expect(headingId('What DebateRizz is')).toBe('what-debaterizz-is');
    expect(headingsOf('# T\n\n## One\n\ntext\n## Two!').map((h) => h.id)).toEqual(['one', 'two']);
  });
});

describe('error boundary', () => {
  it('shows a friendly page with no technical text when a page crashes', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    function Boom(): React.ReactNode {
      throw new Error('secret stack detail xyz');
    }
    const { container } = wrap(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>,
    );
    spy.mockRestore();
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.getByRole('link', { name: /home/i })).toBeTruthy();
    expect(container.textContent).not.toMatch(/secret stack|Error:|at \w+|undefined/);
  });
});
