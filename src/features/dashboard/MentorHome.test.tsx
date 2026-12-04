import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { MentorHome } from './MentorHome';

afterEach(cleanup);
const wrap = (el: JSX.Element) => render(<MemoryRouter>{el}</MemoryRouter>);

describe('MentorHome', () => {
  it('shows rostered debates, dossiers and a how-to-help line, and no XP, streak or badges', () => {
    const debates = [{ id: 'd1', startsAt: '2026-12-10T10:00:00Z', motion: 'This house would ban homework' }];
    const dossiers = [{ id: 'x1', motion: 'Motion A', statusWord: 'In review' }];
    const { container } = wrap(<MentorHome debates={debates} dossiers={dossiers} />);
    expect(screen.getByRole('link', { name: /This house would ban homework/ }).getAttribute('href')).toBe('/debates/d1');
    expect(screen.getByText('Motion A')).toBeTruthy();
    expect(screen.getByText(/How to help/i)).toBeTruthy();
    expect(container.textContent).not.toMatch(/XP|streak|badge/i);
  });
  it('is kind when there is nothing yet', () => {
    wrap(<MentorHome debates={[]} dossiers={[]} />);
    expect(screen.getByText('You are not on a debate roster yet.')).toBeTruthy();
    expect(screen.getByText(/no dossiers yet/i)).toBeTruthy();
  });
});
