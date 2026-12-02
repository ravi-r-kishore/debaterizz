import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LibraryView } from './LibraryView';
import { ReaderTools } from './ReaderTools';
import { filtersFromParams, linksIn, paramsFromFilters, type LibraryFilters, type LibraryItem } from './library';

afterEach(cleanup);

const none: LibraryFilters = { motion: null, level: null, side: null, verified: false, page: 1 };

describe('library filters in the URL', () => {
  it('round-trips and ignores junk', () => {
    const f: LibraryFilters = { motion: '00000000-0000-0000-0000-00000000b001', level: 'senior', side: 'opposition', verified: true, page: 3 };
    expect(filtersFromParams(paramsFromFilters(f))).toEqual(f);
    expect(filtersFromParams(new URLSearchParams('level=x&side=both&motion=%27%3B--&page=-4'))).toEqual(none);
    expect(paramsFromFilters(none).toString()).toBe('');
  });
});

describe('linksIn', () => {
  it('lists https links once, in order', () => {
    expect(linksIn('[a](https://a.org) and [b](https://b.org) and [again](https://a.org)')).toEqual(['https://a.org', 'https://b.org']);
    expect(linksIn('[x](http://nope.org) [y](javascript:alert(1))')).toEqual([]);
  });
});

const item = (over: Partial<LibraryItem> = {}): LibraryItem => ({
  id: 'd1',
  motion: 'This house reads',
  level: 'junior',
  side: 'both',
  verified: true,
  updated_at: '2026-01-01',
  ...over,
});

describe('LibraryView', () => {
  const show = (onChange = vi.fn(), total = 30, filters = none) => {
    render(
      <MemoryRouter>
        <LibraryView items={[item()]} total={total} filters={filters} motions={[{ id: 'm1', text: 'This house reads' }]} onChange={onChange} />
      </MemoryRouter>,
    );
    return onChange;
  };

  it('every filter is a labelled native control, and changing one resets to page 1', () => {
    const onChange = show(vi.fn(), 30, { ...none, page: 2 });
    fireEvent.change(screen.getByLabelText('Level'), { target: { value: 'senior' } });
    expect(onChange).toHaveBeenLastCalledWith({ ...none, level: 'senior', page: 1 });
    fireEvent.change(screen.getByLabelText('Side'), { target: { value: 'proposition' } });
    expect(onChange.mock.calls.at(-1)![0].side).toBe('proposition');
    fireEvent.click(screen.getByLabelText('Faculty Verified only'));
    expect(onChange.mock.calls.at(-1)![0].verified).toBe(true);
    fireEvent.change(screen.getByLabelText('Motion'), { target: { value: 'm1' } });
    expect(onChange.mock.calls.at(-1)![0].motion).toBe('m1');
  });

  it('pages 12 at a time and announces the count', () => {
    const onChange = show(vi.fn(), 30);
    expect(screen.getByText('30 dossiers')).toBeTruthy();
    expect(screen.getByText('Page 1 of 3')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(onChange).toHaveBeenCalledWith({ ...none, page: 2 });
  });

  it('shows an empty state', () => {
    render(
      <MemoryRouter>
        <LibraryView items={[]} total={0} filters={none} motions={[]} onChange={vi.fn()} />
      </MemoryRouter>,
    );
    expect(screen.getByText(/No dossiers match yet/)).toBeTruthy();
  });
});

describe('ReaderTools', () => {
  it('prints through the browser and reports a link', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    const onReport = vi.fn().mockResolvedValue(undefined);
    render(<ReaderTools body="[a](https://a.org)" onReport={onReport} />);
    fireEvent.click(screen.getByRole('button', { name: 'Print or save as PDF' }));
    expect(print).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Report a broken link: https://a.org' }));
    await waitFor(() => expect(screen.getByText(/council will check that link/)).toBeTruthy());
    expect(onReport).toHaveBeenCalledWith('https://a.org');
  });

  it('tells the student when the report fails', async () => {
    render(<ReaderTools body="[a](https://a.org)" onReport={vi.fn().mockRejectedValue(new Error('x'))} />);
    fireEvent.click(screen.getByRole('button', { name: /Report a broken link/ }));
    await waitFor(() => expect(screen.getByText(/could not send that report/)).toBeTruthy());
  });
});

describe('print stylesheet', () => {
  const css = readFileSync('src/styles/index.css', 'utf8');
  const printBlock = css.slice(css.indexOf('@media print'));

  it('hides the page chrome and shows link addresses on paper', () => {
    expect(printBlock).toMatch(/header,\s*footer,\s*nav/);
    expect(printBlock).toContain('display: none');
    expect(printBlock).toContain("attr(href)");
  });

  it('uses no hard-coded colours', () => {
    expect(printBlock).not.toMatch(/#[0-9a-f]{3,8}\b|rgb\(|hsl\(/i);
  });
});
