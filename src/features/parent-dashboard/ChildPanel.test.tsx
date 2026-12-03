import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ChildPanel } from './ChildPanel';
import { ConsentSwitch } from './ConsentSwitch';
import { parentStrings as s } from './strings';

afterEach(cleanup);
const child = {
  child_id: 'c1',
  display_name: 'Fake Child',
  grade: 8,
  status: 'active',
  consent: { photo: false, chat: true, leaderboard: false },
  consented_at: null,
  revoked_at: null,
};

describe('T-138 parent area', () => {
  it('each consent switch has a name and a one-line explanation', () => {
    render(<ChildPanel child={child} onToggle={() => {}} onExport={() => {}} onDelete={() => {}} />);
    const sw = screen.getAllByRole('switch');
    expect(sw).toHaveLength(3);
    for (const el of sw) {
      const d = el.getAttribute('aria-describedby');
      expect(d && document.getElementById(d)?.textContent?.length).toBeGreaterThan(10);
    }
    expect(screen.getByRole('switch', { name: 'Chat' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByRole('switch', { name: 'Leaderboard' }).getAttribute('aria-checked')).toBe('false');
  });
  it('switch is at least 44 px and reports the change', () => {
    const on = vi.fn();
    render(<ConsentSwitch label="Chat" help="Help text here" checked={false} onChange={on} />);
    const el = screen.getByRole('switch', { name: 'Chat' });
    expect(el.className).toMatch(/min-h-11/);
    fireEvent.click(el);
    expect(on).toHaveBeenCalledWith(true);
  });
  it('delete needs a confirm step', () => {
    const onDelete = vi.fn();
    render(<ChildPanel child={child} onToggle={() => {}} onExport={() => {}} onDelete={onDelete} />);
    fireEvent.click(screen.getByRole('button', { name: s.deleteButton }));
    expect(onDelete).not.toHaveBeenCalled();
    const confirm = screen.getByRole('button', { name: s.deleteConfirmButton });
    expect((confirm as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(s.deleteTypeLabel), { target: { value: 'DELETE' } });
    fireEvent.click(screen.getByRole('button', { name: s.deleteConfirmButton }));
    expect(onDelete).toHaveBeenCalledWith('c1', 'DELETE');
  });
});
