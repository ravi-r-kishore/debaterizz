import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RosterManager, type Applicant } from './RosterManager';

afterEach(cleanup);
const applicants: Applicant[] = [
  { user_id: 'u1', display_name: 'Asha', kind: 'speaker', preferred_side: 'prop', status: 'requested' },
  { user_id: 'u2', display_name: 'Ben', kind: 'judge', preferred_side: null, status: 'requested' },
  { user_id: 'u3', display_name: 'Chitra', kind: 'watcher', preferred_side: null, status: 'requested' },
  { user_id: 'u4', display_name: 'Dev', kind: 'speaker', preferred_side: null, status: 'withdrawn' },
];
const roster = [{ user_id: 'u5', display_name: 'Esha', role: 'speaker' as const, side: 'opp' as const, position: 2 }];
const base = { roster, busy: false, message: null, canAct: true };

describe('roster manager', () => {
  it('lists applicants who are not withdrawn, with their side wish in words', () => {
    render(<RosterManager {...base} applicants={applicants} onAssign={() => {}} onUnassign={() => {}} />);
    expect(screen.getByText('Asha')).toBeTruthy();
    expect(screen.getByText(/Proposition/)).toBeTruthy();
    expect(screen.queryByText('Dev')).toBeNull();
  });
  it('assigns a speaker to the chosen seat', () => {
    const onAssign = vi.fn();
    render(<RosterManager {...base} applicants={applicants} onAssign={onAssign} onUnassign={() => {}} />);
    fireEvent.change(screen.getByLabelText('Seat for Asha'), { target: { value: 'prop-2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Assign Asha' }));
    expect(onAssign).toHaveBeenCalledWith('u1', 'speaker', { side: 'prop', position: 2 });
  });
  it('does not assign a speaker without a seat', () => {
    const onAssign = vi.fn();
    render(<RosterManager {...base} applicants={applicants} onAssign={onAssign} onUnassign={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Assign Asha' }));
    expect(onAssign).not.toHaveBeenCalled();
  });
  it('assigns a judge, and offers no assign button for a watcher', () => {
    const onAssign = vi.fn();
    render(<RosterManager {...base} applicants={applicants} onAssign={onAssign} onUnassign={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Assign Ben as judge' }));
    expect(onAssign).toHaveBeenCalledWith('u2', 'judge', null);
    expect(screen.queryByRole('button', { name: /Chitra/ })).toBeNull();
  });
  it('removes a placed person', () => {
    const onUnassign = vi.fn();
    render(<RosterManager {...base} applicants={applicants} onAssign={() => {}} onUnassign={onUnassign} />);
    fireEvent.click(screen.getByRole('button', { name: 'Remove Esha' }));
    expect(onUnassign).toHaveBeenCalledWith('u5');
  });
  it('shows no buttons to council members who cannot act, and shows the server message', () => {
    const { rerender } = render(<RosterManager {...base} canAct={false} applicants={applicants} onAssign={() => {}} onUnassign={() => {}} />);
    expect(screen.queryByRole('button')).toBeNull();
    rerender(<RosterManager {...base} message="Saved." applicants={[]} onAssign={() => {}} onUnassign={() => {}} />);
    expect(screen.getByRole('status').textContent).toBe('Saved.');
  });
});
