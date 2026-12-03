import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ResultsView } from './ResultsView';
import { resultsStrings as s } from './strings';

afterEach(cleanup);

const show = (result: Parameters<typeof ResultsView>[0]['result']) =>
  render(
    <MemoryRouter>
      <ResultsView result={result} />
    </MemoryRouter>,
  );

describe('ResultsView', () => {
  it('shows nothing before the result is published', () => {
    const { container } = show(null);
    expect(container.innerHTML).toBe('');
  });
  it('shows the winner as a word and the recap as plain text', () => {
    show({ winner_side: 'opp', recap_md: 'Good debate.\n<b>not bold</b>' });
    expect(screen.getByRole('heading', { name: s.title })).toBeTruthy();
    expect(screen.getByText(s.winner('opp'))).toBeTruthy();
    expect(screen.getByText(/<b>not bold<\/b>/)).toBeTruthy();
    expect(document.querySelector('b')).toBeNull();
  });
  it('links to My feedback', () => {
    show({ winner_side: 'prop', recap_md: 'x' });
    expect(screen.getByRole('link', { name: s.feedbackLink }).getAttribute('href')).toBe('/me/feedback');
  });
});
