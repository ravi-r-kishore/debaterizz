import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { TopicList } from './TopicList';
import { TopicDetailView } from './TopicDetailView';
import { ProposeMotion } from './ProposeMotion';
import { motionProblems, safeSourceUrl, totalPages } from './topics';

afterEach(cleanup);
const wrap = (el: JSX.Element) => render(<MemoryRouter>{el}</MemoryRouter>);

describe('topic helpers', () => {
  it('pages by 12', () => {
    expect(totalPages(0)).toBe(1);
    expect(totalPages(12)).toBe(1);
    expect(totalPages(13)).toBe(2);
  });
  it('only lets https links through', () => {
    expect(safeSourceUrl('https://example.invalid/a')).toBe('https://example.invalid/a');
    expect(safeSourceUrl('javascript:alert(1)')).toBeNull();
    expect(safeSourceUrl('http://example.invalid')).toBeNull();
    expect(safeSourceUrl(null)).toBeNull();
  });
  it('checks motion limits like the database', () => {
    expect(motionProblems('abc', '', '').motion).toBe('motionShort');
    expect(motionProblems('This house would fake', '', '').motion).toBeNull();
    expect(motionProblems('This house would fake', 'x'.repeat(201), '').why).toBe('whyLong');
  });
});

describe('TopicList', () => {
  const base = {
    topics: [{ id: 't1', text: 'This house would fake it', category: 'Education' }],
    total: 30,
    page: 1,
    category: null,
    search: '',
    categories: ['Education', 'Sport'],
  };
  it('asks the server for the next page, a category, and a search', () => {
    const onChange = vi.fn();
    wrap(<TopicList {...base} onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(onChange).toHaveBeenLastCalledWith({ category: null, search: '', page: 2 });
    fireEvent.click(screen.getByRole('button', { name: 'Sport' }));
    expect(onChange).toHaveBeenLastCalledWith({ category: 'Sport', search: '', page: 1 });
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'fake' } });
    fireEvent.submit(screen.getByRole('search'));
    expect(onChange).toHaveBeenLastCalledWith({ category: null, search: 'fake', page: 1 });
    expect(screen.getByRole('link', { name: 'This house would fake it' }).getAttribute('href')).toBe('/topics/t1');
    expect((screen.getByRole('button', { name: 'Previous' }) as HTMLButtonElement).disabled).toBe(true);
  });
  it('has a kind empty state', () => {
    wrap(<TopicList {...base} topics={[]} total={0} onChange={() => {}} />);
    expect(screen.getByText(/No topics match yet/)).toBeTruthy();
  });
});

describe('TopicDetailView', () => {
  const topic = {
    id: 't1',
    text: 'This house would fake it',
    category: 'Education',
    context: '<script>alert(1)</script>\n\nSecond paragraph',
    points: [
      { id: 'p1', side: 'prop' as const, point: 'For one', counterpoint: 'Counter one', sourceLabel: 'Src', sourceUrl: 'https://example.invalid/x' },
      { id: 'p2', side: 'opp' as const, point: 'Against one', counterpoint: null, sourceLabel: 'Bad', sourceUrl: 'javascript:alert(1)' },
    ],
  };
  it('header carries a decorative cover chosen from the category', () => {
    const { container } = wrap(<TopicDetailView topic={topic} />);
    const img = container.querySelector('img');
    expect(img?.getAttribute('alt')).toBe('');
    expect(img?.getAttribute('src')).toContain('motion-homework');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('This house would fake it');
  });
  it('shows context as inert text and opens all points', () => {
    const { container } = wrap(<TopicDetailView topic={topic} />);
    expect(container.querySelector('script')).toBeNull();
    expect(screen.getByText('<script>alert(1)</script>')).toBeTruthy();
    expect(screen.queryByText(/Counter one/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Open all points' }));
    expect(screen.getByText(/Counter one/)).toBeTruthy();
    const good = screen.getByRole('link', { name: 'Source: Src' });
    expect(good.getAttribute('rel')).toContain('noopener');
    expect(screen.queryByRole('link', { name: 'Source: Bad' })).toBeNull();
    expect(screen.getByText('Source: Bad')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Close all points' }));
    expect(screen.queryByText(/Counter one/)).toBeNull();
  });
  it('has For and Against tabs for phones, For first', () => {
    wrap(<TopicDetailView topic={topic} />);
    const tabs = screen.getAllByRole('tab');
    expect(tabs.map((t) => t.textContent)).toEqual(['Points for', 'Points against']);
    expect(tabs[0]!.getAttribute('aria-selected')).toBe('true');
    fireEvent.click(tabs[1]!);
    expect(tabs[1]!.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('navigation', { name: 'Breadcrumb' })).toBeTruthy();
  });
});

describe('ProposeMotion', () => {
  it('blocks a too-short motion and sends a good one', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    wrap(<ProposeMotion onSubmit={onSubmit} />);
    fireEvent.click(screen.getByRole('button', { name: 'Send for review' }));
    expect(screen.getByRole('alert').textContent).toMatch(/5 to 300/);
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Motion'), { target: { value: 'This house would fake a motion' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send for review' }));
    await waitFor(() => expect(screen.getByRole('status')).toBeTruthy());
    expect(onSubmit).toHaveBeenCalledOnce();
  });
  it('shows a friendly error when sending fails', async () => {
    wrap(<ProposeMotion onSubmit={() => Promise.reject(new Error('x'))} />);
    fireEvent.change(screen.getByLabelText('Motion'), { target: { value: 'This house would fake a motion' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send for review' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/could not send/));
  });
});
