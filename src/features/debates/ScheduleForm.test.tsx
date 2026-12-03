import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ScheduleForm } from './ScheduleForm';

afterEach(cleanup);
const motions = [{ id: 'm1', text: 'This house tests things' }, { id: 'm2', text: 'This house plays chess' }];

describe('schedule form', () => {
  it('offers the approved topics and the two length presets', () => {
    render(<ScheduleForm motions={motions} message={null} busy={false} onSubmit={() => {}} />);
    expect(screen.getByRole('option', { name: 'This house plays chess' })).toBeTruthy();
    expect(screen.getByRole('option', { name: /^Standard/ })).toBeTruthy();
    expect(screen.getByRole('option', { name: /^Short/ })).toBeTruthy();
  });
  it('submits the choices, with judges as a number', () => {
    const onSubmit = vi.fn();
    render(<ScheduleForm motions={motions} message={null} busy={false} onSubmit={onSubmit} />);
    fireEvent.change(screen.getByLabelText('Topic'), { target: { value: 'm2' } });
    fireEvent.change(screen.getByLabelText('Date and time (IST)'), { target: { value: '2099-01-10T17:00' } });
    fireEvent.change(screen.getByLabelText('Number of judges'), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Schedule debate' }));
    expect(onSubmit).toHaveBeenCalledWith({ motionId: 'm2', preset: 'standard', whenIst: '2099-01-10T17:00', judges: 3 });
  });
  it('shows a friendly message and does not submit a past time', () => {
    const onSubmit = vi.fn();
    render(<ScheduleForm motions={motions} message={null} busy={false} onSubmit={onSubmit} />);
    fireEvent.change(screen.getByLabelText('Date and time (IST)'), { target: { value: '2001-01-10T17:00' } });
    fireEvent.click(screen.getByRole('button', { name: 'Schedule debate' }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toMatch(/future/);
  });
  it('says when there are no approved topics', () => {
    render(<ScheduleForm motions={[]} message={null} busy={false} onSubmit={() => {}} />);
    expect(screen.getByText(/No approved topics/)).toBeTruthy();
  });
});
