import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { MyMotions } from './MyMotions';
import { MOTION_CATEGORIES, mergeCategories, myMotionKind, type MyMotion } from './topics';
import { topicStrings as s } from './strings';

afterEach(cleanup);

describe('UX review: My motions', () => {
  it('works out the status from the motion and its newest decision', () => {
    expect(myMotionKind('submitted', 'pending_review')).toBe('in_review');
    expect(myMotionKind('draft', 'changes_requested')).toBe('changes_requested');
    expect(myMotionKind('draft', null)).toBe('draft');
    expect(myMotionKind('approved', 'approved')).toBe('approved');
    expect(myMotionKind('rejected', 'rejected')).toBe('rejected');
    expect(myMotionKind('hidden', 'approved')).toBe('hidden');
  });

  it('lists each motion with a status chip, the reason, and a link when live', () => {
    const items: MyMotion[] = [
      { id: 'a', text: 'THW ban homework', category: 'Education', kind: 'approved', reason: null },
      { id: 'b', text: 'THW lower the voting age', category: 'Politics & Governance', kind: 'changes_requested', reason: 'Add a source' },
    ];
    render(
      <MemoryRouter>
        <MyMotions items={items} />
      </MemoryRouter>,
    );
    expect(screen.getByText(s.mineStatus.approved)).toBeTruthy();
    expect(screen.getByText(s.mineStatus.changes_requested)).toBeTruthy();
    expect(screen.getByText(/Add a source/)).toBeTruthy();
    expect(screen.getAllByRole('link', { name: s.mineOpen })).toHaveLength(1);
  });

  it('shows a friendly empty state', () => {
    render(
      <MemoryRouter>
        <MyMotions items={[]} />
      </MemoryRouter>,
    );
    expect(screen.getByText(s.mineEmpty)).toBeTruthy();
  });

  it('merges categories that differ only in case, keeping the fixed list', () => {
    const merged = mergeCategories(['education', 'Education', ...MOTION_CATEGORIES]);
    expect(merged.filter((c) => c.toLowerCase() === 'education')).toHaveLength(1);
    for (const c of MOTION_CATEGORIES) expect(merged).toContain(c);
  });
});
