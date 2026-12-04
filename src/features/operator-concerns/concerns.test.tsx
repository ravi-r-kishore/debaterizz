import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { addEntry, closeIncident, getIncident, listEscalations, maintenanceSet, setContact, setLevel } from './api';
import { Concerns, type ConcernActions } from './Concerns';
import { BackSoon } from './BackSoon';
import { concernStrings as s } from './strings';

afterEach(cleanup);

const incident = {
  id: 7, level: 2, source: 'report', ref: null, status: 'open', content_copy: 'copied text', opened_at: '2026-12-01',
  closed_at: null, outcome: null, review_note: null,
  timeline: [{ at: '2026-12-01', kind: 'opened', note: 'Opened', by: 'Op' }],
};
const actions = (over: Partial<ConcernActions> = {}): ConcernActions => ({
  escalations: [{ source: 'report', id: '7', level: 2, age_hours: 5, status: 'incident' }],
  contacts: [{ kind: 'childline', label: 'Childline', value: '1098', updated_at: '2026-12-01' }],
  maintenanceOn: false,
  onOpen: vi.fn().mockResolvedValue(incident),
  onEntry: vi.fn().mockResolvedValue(true),
  onLevel: vi.fn().mockResolvedValue(true),
  onClose: vi.fn().mockResolvedValue(true),
  onContact: vi.fn().mockResolvedValue(true),
  onMaintenance: vi.fn().mockResolvedValue(true),
  ...over,
});

describe('api', () => {
  it('calls the server functions with the right names', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: [], error: null });
    const c = { rpc } as never;
    await listEscalations(c);
    expect(rpc).toHaveBeenCalledWith('escalations_list');
    await getIncident(c, 7);
    expect(rpc).toHaveBeenCalledWith('incident_get', { p_id: 7 });
    await addEntry(c, 7, 'note', 'hello there');
    expect(rpc).toHaveBeenCalledWith('incident_add_event', { p_id: 7, p_kind: 'note', p_note: 'hello there' });
    await setLevel(c, 7, 3);
    expect(rpc).toHaveBeenCalledWith('incident_set_level', { p_id: 7, p_level: 3 });
    await closeIncident(c, 7, 'Sorted out fully', '');
    expect(rpc).toHaveBeenCalledWith('incident_close', { p_id: 7, p_outcome: 'Sorted out fully', p_review_note: '' });
    await setContact(c, 'police', 'Local police', '100');
    expect(rpc).toHaveBeenCalledWith('contact_sheet_set', { p_kind: 'police', p_label: 'Local police', p_value: '100' });
    await maintenanceSet(c, true, 'Fixing the database');
    expect(rpc).toHaveBeenCalledWith('maintenance_set', { p_on: true, p_reason: 'Fixing the database' });
  });
  it('returns false or null on server errors', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { message: 'x' } });
    expect(await getIncident({ rpc } as never, 1)).toBeNull();
    expect(await setLevel({ rpc } as never, 1, 2)).toBe(false);
  });
});

describe('Concerns', () => {
  const openFirst = async () => {
    fireEvent.click(screen.getByRole('button', { name: /Level 2/ }));
    await waitFor(() => screen.getByText('copied text'));
  };
  it('lists urgent items and opens one', async () => {
    const a = actions();
    render(<Concerns {...a} />);
    await openFirst();
    expect(a.onOpen).toHaveBeenCalledWith('report', '7');
  });
  it('says so when nothing is open', () => {
    render(<Concerns {...actions({ escalations: [] })} />);
    expect(screen.getByText(s.none)).toBeTruthy();
  });
  it('will not close without an outcome of 10 characters', async () => {
    const a = actions();
    render(<Concerns {...a} />);
    await openFirst();
    fireEvent.click(screen.getByRole('button', { name: s.close }));
    expect(a.onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toBe(s.needOutcome);
  });
  it('asks for the review note on a level 3 record', async () => {
    const a = actions({ onOpen: vi.fn().mockResolvedValue({ ...incident, level: 3 }) });
    render(<Concerns {...a} />);
    await openFirst();
    fireEvent.change(screen.getByLabelText(s.outcome), { target: { value: 'Family told, post removed' } });
    fireEvent.click(screen.getByRole('button', { name: s.close }));
    expect(a.onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toBe(s.needReview);
  });
  it('turning maintenance on needs a reason of 10 characters', () => {
    const a = actions();
    render(<Concerns {...a} />);
    fireEvent.click(screen.getByRole('button', { name: s.maintOn }));
    expect(a.onMaintenance).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText(s.maintReason), { target: { value: 'Fixing the database' } });
    fireEvent.click(screen.getByRole('button', { name: s.maintOn }));
    expect(a.onMaintenance).toHaveBeenCalledWith(true, 'Fixing the database');
  });
  it('shows the contact sheet and saves a change', () => {
    const a = actions();
    render(<Concerns {...a} />);
    fireEvent.change(screen.getByLabelText('Childline'), { target: { value: '1098 ' } });
    fireEvent.click(screen.getByRole('button', { name: `${s.save} Childline` }));
    expect(a.onContact).toHaveBeenCalledWith('childline', 'Childline', '1098 ');
  });
});

describe('BackSoon', () => {
  it('shows no technical text', () => {
    render(<BackSoon />);
    const t = document.body.textContent ?? '';
    expect(t).toContain(s.backSoonTitle);
    expect(t).not.toMatch(/error|exception|supabase|stack|500|database/i);
  });
});
