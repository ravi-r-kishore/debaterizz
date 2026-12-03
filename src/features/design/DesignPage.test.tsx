import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import axe from 'axe-core';
import { afterEach, describe, expect, it } from 'vitest';
import { DesignPage } from './DesignPage';

afterEach(cleanup);

async function violations(el: Element) {
  const r = await axe.run(el, { rules: { 'color-contrast': { enabled: false } } });
  return r.violations.map((v) => `${v.id}: ${v.nodes[0]?.html.slice(0, 80)}`);
}

describe('/design gallery', () => {
  it('has no axe violations in light and dark', async () => {
    const { container } = render(<DesignPage />);
    expect(await violations(container)).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Use dark theme' }));
    expect(container.querySelector('.dark')).not.toBeNull();
    expect(await violations(container)).toEqual([]);
  });
  it('shows all six statuses and both sides, each with a word', () => {
    const { container } = render(<DesignPage />);
    const t = container.textContent ?? '';
    for (const w of ['Live', 'Upcoming', 'Past', 'Pending', 'Approved', 'Rejected', 'Proposition', 'Opposition'])
      expect(t).toContain(w);
  });
  it('can show the 375 px and 1024 px widths', () => {
    const { container } = render(<DesignPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Phone, 375 px' }));
    expect(container.innerHTML).toContain('max-width: 375px');
    fireEvent.click(screen.getByRole('button', { name: 'Desktop, 1024 px' }));
    expect(container.innerHTML).toContain('max-width: 1024px');
  });
});
