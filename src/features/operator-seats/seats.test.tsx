import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { addSeat, listSeats, needsDeputy, removeSeat, type SeatRow } from './api';
import { DeputyBanner, Seats, type SeatsActions } from './Seats';
import { seatStrings as s } from './strings';

afterEach(cleanup);

const row = (over: Partial<SeatRow>): SeatRow => ({ profile_id: 'p1', display_name: 'Operator', seat: 'operator', is_me: true, ...over });
const actions = (seats: SeatRow[], over: Partial<SeatsActions> = {}): SeatsActions => ({
  seats,
  onAdd: vi.fn().mockResolvedValue(true),
  onRemove: vi.fn().mockResolvedValue(true),
  ...over,
});
const two = [row({}), row({ profile_id: 'p2', display_name: 'Deputy', seat: 'deputy', is_me: false })];
const spare = row({ profile_id: 'p3', display_name: 'New adult', seat: null, is_me: false });

describe('api', () => {
  it('uses the right server functions', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: [], error: null });
    const c = { rpc } as never;
    await listSeats(c);
    expect(rpc).toHaveBeenCalledWith('admin_seats_list');
    await addSeat(c, 'p3', 'deputy');
    expect(rpc).toHaveBeenCalledWith('add_admin_seat', { p_profile: 'p3', p_seat: 'deputy' });
    await removeSeat(c, 'p2');
    expect(rpc).toHaveBeenCalledWith('remove_admin_seat', { p_profile: 'p2' });
    await needsDeputy(c);
    expect(rpc).toHaveBeenCalledWith('admin_needs_deputy');
  });
  it('gives safe answers on errors', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { message: 'x' } });
    const c = { rpc } as never;
    expect(await listSeats(c)).toEqual([]);
    expect(await addSeat(c, 'p', 'operator')).toBe(false);
    expect(await removeSeat(c, 'p')).toBe(false);
    expect(await needsDeputy(c)).toBe(false);
  });
});

describe('DeputyBanner', () => {
  it('shows only when a Deputy is needed', () => {
    const { rerender } = render(<DeputyBanner needed />);
    expect(screen.getByRole('alert').textContent).toBe(s.bannerText);
    rerender(<DeputyBanner needed={false} />);
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('Seats', () => {
  it('lists the seats and marks the signed-in adult', () => {
    render(<Seats {...actions(two)} />);
    expect(screen.getByText(s.seatLine('Operator', 'operator', true))).toBeTruthy();
    expect(screen.getByText(s.seatLine('Deputy', 'deputy', false))).toBeTruthy();
  });
  it('cannot remove yourself', () => {
    render(<Seats {...actions(two)} />);
    expect(screen.queryByRole('button', { name: s.removeFor('Operator') })).toBeNull();
    expect(screen.getByRole('button', { name: s.removeFor('Deputy') })).toBeTruthy();
  });
  it('disables Remove while only two adults hold seats, so the add comes first', () => {
    render(<Seats {...actions(two)} />);
    expect((screen.getByRole('button', { name: s.removeFor('Deputy') }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(s.addFirst)).toBeTruthy();
  });
  it('allows Remove once a third adult holds a seat, after confirming', async () => {
    const third = row({ profile_id: 'p3', display_name: 'New adult', seat: 'operator', is_me: false });
    const a = actions([...two, third]);
    render(<Seats {...a} />);
    fireEvent.click(screen.getByRole('button', { name: s.removeFor('New adult') }));
    expect(a.onRemove).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: s.confirmRemove }));
    await waitFor(() => expect(a.onRemove).toHaveBeenCalledWith('p3'));
  });
  it('adds a new adult with the chosen seat', async () => {
    const a = actions([...two, spare]);
    render(<Seats {...a} />);
    fireEvent.change(screen.getByLabelText(s.pickAdult), { target: { value: 'p3' } });
    fireEvent.change(screen.getByLabelText(s.pickSeat), { target: { value: 'deputy' } });
    fireEvent.click(screen.getByRole('button', { name: s.add }));
    await waitFor(() => expect(a.onAdd).toHaveBeenCalledWith('p3', 'deputy'));
  });
  it('says so when there is no one to add', () => {
    render(<Seats {...actions(two)} />);
    expect(screen.getByText(s.noCandidates)).toBeTruthy();
  });
  it('shows a plain failure message', async () => {
    const a = actions([...two, spare], { onAdd: vi.fn().mockResolvedValue(false) });
    render(<Seats {...a} />);
    fireEvent.change(screen.getByLabelText(s.pickAdult), { target: { value: 'p3' } });
    fireEvent.click(screen.getByRole('button', { name: s.add }));
    expect((await screen.findByRole('alert')).textContent).toBe(s.failed);
  });
});
