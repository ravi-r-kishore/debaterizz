import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ToastProvider, useToast } from '../features/shell/Toast';

const css = readFileSync('src/styles/index.css', 'utf8');
const tw = readFileSync('tailwind.config.js', 'utf8');

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('T-139 motion rules in CSS', () => {
  it('has one reduced-motion rule that removes every animation and transition', () => {
    const block = css.slice(css.indexOf('prefers-reduced-motion'));
    expect(block).toMatch(/animation:\s*none\s*!important/);
    expect(block).toMatch(/transition:\s*none\s*!important/);
    expect(css.match(/prefers-reduced-motion/g)).toHaveLength(1);
  });
  it('defines only the allowed keyframes', () => {
    const names = [...(css + tw).matchAll(/(?:@keyframes\s+|^\s{6}['"]?)([a-z-]+)['"]?\s*[:{]/gm)].map((m) => m[1]);
    for (const dropped of ['ticker', 'marquee', 'orb', 'float', 'gradient', 'shimmer', 'line-draw', 'ping']) {
      expect(css + tw).not.toMatch(new RegExp(`(keyframes\\s+|animation:\\s*)${dropped}`));
    }
    expect(names.length).toBeGreaterThan(0);
    expect(css).toMatch(/@keyframes fade-up/);
    expect(css).toMatch(/@keyframes toast-in/);
    expect(css).toMatch(/@keyframes toast-out/);
  });
  it('fade-up is 8 px and 200 to 300 ms', () => {
    expect(css).toMatch(/@keyframes fade-up[^}]*translateY\(8px\)/s);
    expect(css).toMatch(/\.enter\s*{[^}]*animation:\s*fade-up 250ms/s);
  });
});

function Fire() {
  const t = useToast();
  return <button onClick={() => t.show('Saved')}>go</button>;
}

describe('T-139 toast', () => {
  it('stays 4 seconds, then leaves', () => {
    vi.useFakeTimers();
    render(
      <ToastProvider>
        <Fire />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByText('go'));
    expect(screen.getByText('Saved')).toBeTruthy();
    act(() => {
      vi.advanceTimersByTime(3900);
    });
    expect(screen.queryByText('Saved')).toBeTruthy();
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(screen.queryByText('Saved')).toBeNull();
  });
});
