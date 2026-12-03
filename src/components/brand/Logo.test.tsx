import { readFileSync } from 'node:fs';
import { cleanup, render, screen } from '@testing-library/react';
import axe from 'axe-core';
import { afterEach, describe, expect, it } from 'vitest';
import { Logo, LogoMark } from './Logo';

afterEach(cleanup);

describe('LogoMark', () => {
  it('on its own it is an image with a text alternative', () => {
    render(<LogoMark title="DebateRizz home" />);
    expect(screen.getByRole('img', { name: 'DebateRizz home' })).toBeTruthy();
  });
  it('is hidden from screen readers when it sits beside the word', () => {
    const { container } = render(<LogoMark decorative />);
    expect(container.querySelector('svg')!.getAttribute('aria-hidden')).toBe('true');
    expect(screen.queryByRole('img')).toBeNull();
  });
  it('has a square cue in one bubble and a round cue in the other', () => {
    const { container } = render(<LogoMark decorative />);
    const paths = [...container.querySelectorAll('path')].map((p) => p.getAttribute('d')!);
    expect(paths.length).toBe(2);
    expect(paths[0]).toContain('h10v10'); // square cutout in the Proposition bubble
    expect(paths[1]).toContain('a6 6 0 1 0 12 0'); // circle cutout in the Opposition bubble
  });
  it('colour version uses the prop and opp tokens; mono uses one colour', () => {
    const c = render(<LogoMark decorative />).container.innerHTML;
    expect(c).toContain('var(--prop)');
    expect(c).toContain('var(--opp)');
    cleanup();
    const m = render(<LogoMark decorative mono />).container.innerHTML;
    expect(m).not.toContain('var(--prop)');
    expect(m).not.toContain('var(--opp)');
    expect(m).toContain('currentColor');
  });
});

describe('Logo (mark and wordmark)', () => {
  it('shows the word as real text, not inside an image', () => {
    const { container } = render(<Logo />);
    expect(container.textContent).toContain('DebateRizz');
    expect(container.querySelector('svg')!.getAttribute('aria-hidden')).toBe('true');
  });
  it('has no axe violations', async () => {
    const { container } = render(<Logo />);
    const r = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } });
    expect(r.violations).toEqual([]);
  });
  it('has no hard-coded colour in the component', () => {
    const src = readFileSync('src/components/brand/Logo.tsx', 'utf8');
    expect(src).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });
});
