import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MentorQueue } from './MentorQueue';
import { decideMentor, listPending, recommendMentor } from './api';

afterEach(cleanup);

const row = { profile_id: 'p1', display_name: 'Sam', institution: 'Uni', email_domain: 'uni.edu', applied_at: '2026-12-01T00:00:00Z', recommended: false, recommend_note: null };

describe('mentor queue api', () => {
  it('calls the server functions with the right names', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: 'ok', error: null });
    const c = { rpc } as never;
    await recommendMentor(c, 'p1', 'good');
    expect(rpc).toHaveBeenCalledWith('recommend_mentor', { p_profile: 'p1', p_note: 'good' });
    expect(await decideMentor(c, 'p1', 'decline', 'no')).toBe(true);
    expect(rpc).toHaveBeenCalledWith('decide_mentor', { p_profile: 'p1', p_decision: 'decline', p_note: 'no' });
    rpc.mockResolvedValue({ data: null, error: { message: 'x' } });
    expect(await decideMentor(c, 'p1', 'approve', '')).toBe(false);
    expect(await listPending(c)).toEqual([]);
  });
});

describe('MentorQueue', () => {
  it('shows the domain and only offers approve after a recommendation', () => {
    render(<MentorQueue rows={[row]} onRecommend={vi.fn()} onDecide={vi.fn()} />);
    expect(screen.getByText(/uni\.edu/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^approve/i })).toBeNull();
  });
  it('declining needs a note', async () => {
    const onDecide = vi.fn().mockResolvedValue(true);
    render(<MentorQueue rows={[row]} onRecommend={vi.fn()} onDecide={onDecide} />);
    fireEvent.click(screen.getByRole('button', { name: /^decline/i }));
    expect(onDecide).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText(/note/i), { target: { value: 'not a school' } });
    fireEvent.click(screen.getByRole('button', { name: /^decline/i }));
    await waitFor(() => expect(onDecide).toHaveBeenCalledWith('p1', 'decline', 'not a school'));
  });
  it('approve shows once recommended', () => {
    const rec = Object.assign({}, row, { recommended: true });
    render(<MentorQueue rows={[rec]} onRecommend={vi.fn()} onDecide={vi.fn()} />);
    expect(screen.getByRole('button', { name: /^approve/i })).toBeTruthy();
  });
});
