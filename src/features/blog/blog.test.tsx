import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { BlogList, BlogPostView, WriteBlog } from './BlogViews';
import { blogJsonLd, blogProblems, blogTotalPages, plainExcerpt } from './blog';

afterEach(cleanup);
const wrap = (el: JSX.Element) => render(<MemoryRouter>{el}</MemoryRouter>);

const post = {
  id: 'p1',
  title: 'How to rebut',
  body: '## Start\n\nListen first, then answer the strongest point.',
  publishedAt: '2026-03-01T00:00:00Z',
};

describe('blog helpers', () => {
  it('pages by 10', () => {
    expect(blogTotalPages(0)).toBe(1);
    expect(blogTotalPages(11)).toBe(2);
  });
  it('makes a plain excerpt', () => {
    expect(plainExcerpt('## Head\n\n- one\n- two')).toBe('Head one two');
    expect(plainExcerpt('word '.repeat(100), 20).endsWith('…')).toBe(true);
  });
  it('checks limits like the database', () => {
    expect(blogProblems('', 'x').title).toBe(true);
    expect(blogProblems('t', 'x'.repeat(20001)).body).toBe(true);
    expect(blogProblems('t', 'x')).toEqual({ title: false, body: false });
  });
});

describe('public blog pages', () => {
  it('lists posts with links and no author', () => {
    wrap(<BlogList posts={[{ id: 'p1', title: 'How to rebut', excerpt: 'Listen first', publishedAt: null }]} total={1} page={1} />);
    expect(screen.getByRole('link', { name: 'How to rebut' }).getAttribute('href')).toBe('/blog/p1');
    expect(document.body.textContent).not.toMatch(/by /i);
  });
  it('sets SEO tags and JSON-LD with no person named, and removes them on leave', () => {
    const { unmount } = wrap(<BlogPostView post={post} />);
    expect(document.title).toBe('How to rebut | DebateRizz');
    expect(document.head.querySelector('meta[name="description"]')?.getAttribute('content')).toContain('Listen first');
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toContain('/blog/p1');
    const ld = JSON.parse(document.head.querySelector('script[type="application/ld+json"]')!.textContent!);
    expect(ld['@type']).toBe('BlogPosting');
    expect(ld.author).toBeUndefined();
    expect(ld.publisher.name).toBe('DebateRizz');
    unmount();
    expect(document.head.querySelector('script[type="application/ld+json"]')).toBeNull();
  });
  it('public data shapes carry no author or student name fields', () => {
    const json = JSON.stringify(blogJsonLd(post, 'https://example.invalid'));
    expect(json).not.toMatch(/author|display_name|student/i);
    expect(Object.keys(post)).not.toContain('authorId');
  });
  it('renders an injected body as plain text', () => {
    wrap(<BlogPostView post={{ ...post, body: '<img src=x onerror=alert(1)> <script>alert(1)</script>' }} />);
    expect(document.querySelector('img')).toBeNull();
    expect(document.querySelector('article script')).toBeNull();
  });
});

describe('WriteBlog', () => {
  it('blocks an empty post and sends a good one', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<WriteBlog onSubmit={onSubmit} />);
    fireEvent.click(screen.getByRole('button', { name: 'Send for review' }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText('The title needs 1 to 120 characters.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Tips' } });
    fireEvent.change(screen.getByLabelText('Post'), { target: { value: 'Be kind.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send for review' }));
    await waitFor(() => expect(screen.getByRole('status')).toBeTruthy());
    expect(onSubmit).toHaveBeenCalledWith({ title: 'Tips', body: 'Be kind.' });
  });
});
