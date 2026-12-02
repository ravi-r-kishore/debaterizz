import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ResourceLibrary } from './ResourceLibrary';
import { ShareResource } from './ShareResource';
import {
  defaultFilters,
  filtersFromParams,
  paramsFromFilters,
  resourceProblems,
  type ResourceFilters,
  type ResourceRow,
} from './resources';

afterEach(cleanup);

describe('filters in the URL', () => {
  it('round-trips, and ignores junk including a sort column that is not on the list', () => {
    const f: ResourceFilters = { format: 'template', level: 'senior', topic: 'Health', sort: 'format', dir: 'desc', page: 2 };
    expect(filtersFromParams(paramsFromFilters(f))).toEqual(f);
    expect(filtersFromParams(new URLSearchParams('format=video&level=x&sort=title;drop&dir=up&page=0'))).toEqual(defaultFilters);
    expect(paramsFromFilters(defaultFilters).toString()).toBe('');
  });
});

describe('resourceProblems', () => {
  const ok = { title: 'A guide', url: 'https://example.org/g', format: 'guide', level: 'junior', topic: '', description: '' } as const;
  it('accepts a good one', () => expect(resourceProblems(ok)).toEqual({}));
  it('refuses http, javascript, spaces, passwords in the link', () => {
    for (const url of ['http://example.org', 'javascript:alert(1)', 'https://exa mple.org', 'https://user:pw@example.org/', 'https://a@evil.example/'])
      expect(resourceProblems({ ...ok, url }).url, url).toBe(true);
  });
  it('limits lengths', () => {
    expect(resourceProblems({ ...ok, title: '' }).title).toBe(true);
    expect(resourceProblems({ ...ok, title: 'x'.repeat(121) }).title).toBe(true);
    expect(resourceProblems({ ...ok, description: 'x'.repeat(201) }).description).toBe(true);
  });
});

const row = (n: number, over: Partial<ResourceRow> = {}): ResourceRow => ({
  id: `r${n}`,
  title: `Resource ${n}`,
  url: `https://example.org/${n}`,
  format: 'guide',
  level: 'junior',
  topic: 'Health',
  description: null,
  ...over,
});

describe('ResourceLibrary', () => {
  const show = (filters = defaultFilters, total = 30) => {
    const onChange = vi.fn();
    render(
      <MemoryRouter>
        <ResourceLibrary items={[row(1), row(2, { format: 'template', level: null, topic: null })]} total={total} filters={filters} topics={['Health', 'Education']} onChange={onChange} />
      </MemoryRouter>,
    );
    return onChange;
  };

  it('chips are toggle buttons that reset to page 1', () => {
    const onChange = show({ ...defaultFilters, page: 2 });
    const format = screen.getByRole('group', { name: 'Format' });
    fireEvent.click(Array.from(format.querySelectorAll('button')).find((b) => b.textContent === 'Template')!);
    expect(onChange).toHaveBeenLastCalledWith({ ...defaultFilters, format: 'template', page: 1 });
    const topic = screen.getByRole('group', { name: 'Topic' });
    fireEvent.click(Array.from(topic.querySelectorAll('button')).find((b) => b.textContent === 'Education')!);
    expect(onChange.mock.calls.at(-1)![0].topic).toBe('Education');
    expect(Array.from(format.querySelectorAll('button')).find((b) => b.textContent === 'All')!.getAttribute('aria-pressed')).toBe('true');
  });

  it('sort headers are buttons and say which way they sort', () => {
    const onChange = show();
    expect(screen.getAllByRole('columnheader')[0]!.getAttribute('aria-sort')).toBe('ascending');
    fireEvent.click(screen.getByRole('button', { name: /Sort by Title, now Z to A/ }));
    expect(onChange).toHaveBeenLastCalledWith({ ...defaultFilters, sort: 'title', dir: 'desc', page: 1 });
    fireEvent.click(screen.getByRole('button', { name: /Sort by Format/ }));
    expect(onChange.mock.calls.at(-1)![0]).toMatchObject({ sort: 'format', dir: 'asc' });
  });

  it('opens links safely in a new tab, in both the table and the phone cards', () => {
    show();
    const links = screen.getAllByRole('link', { name: /Open link: Resource 1/ });
    expect(links).toHaveLength(2);
    for (const a of links) {
      expect(a.getAttribute('target')).toBe('_blank');
      expect(a.getAttribute('rel')).toBe('noopener noreferrer');
      expect(a.getAttribute('href')).toBe('https://example.org/1');
    }
  });

  it('pages 12 at a time', () => {
    const onChange = show();
    expect(screen.getByText('Page 1 of 3')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(onChange).toHaveBeenCalledWith({ ...defaultFilters, page: 2 });
  });

  it('shows an empty state', () => {
    render(
      <MemoryRouter>
        <ResourceLibrary items={[]} total={0} filters={defaultFilters} topics={[]} onChange={vi.fn()} />
      </MemoryRouter>,
    );
    expect(screen.getByText(/No resources match yet/)).toBeTruthy();
  });
});

describe('ShareResource', () => {
  it('stops a bad link before sending, and sends a good one once', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<ShareResource onSubmit={onSubmit} />);
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Speech guide' } });
    fireEvent.change(screen.getByLabelText('Link'), { target: { value: 'http://example.org' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send for review' }));
    expect(screen.getByText(/starts with https:\/\//)).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Link'), { target: { value: 'https://example.org/g' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send for review' }));
    await waitFor(() => expect(screen.getByText(/Thank you/)).toBeTruthy());
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('shows a calm error when the server refuses', async () => {
    render(<ShareResource onSubmit={vi.fn().mockRejectedValue(new Error('blocked'))} />);
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'T' } });
    fireEvent.change(screen.getByLabelText('Link'), { target: { value: 'https://example.org/g' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send for review' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/could not send/));
  });
});
