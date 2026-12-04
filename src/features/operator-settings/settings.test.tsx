import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { listFilters, listSettings, removeFilter, saveSetting } from './api';
import { OperatorSettings, type SettingsActions } from './OperatorSettings';
import { settingsStrings as s } from './strings';

afterEach(cleanup);

const LABEL = 'XP for signing up to a debate';

const actions = (over: Partial<SettingsActions> = {}): SettingsActions => ({
  settings: [
    { key: 'xp_signup', label: LABEL, value: 10, default_val: 10, min_val: 0, max_val: 50, owner: 'council', changed_by_name: null, changed_at: null },
  ],
  filters: [{ kind: 'word', value: 'badword', added_at: '2026-12-01' }],
  onSave: vi.fn().mockResolvedValue(true),
  onRemoveFilter: vi.fn().mockResolvedValue(true),
  ...over,
});

describe('api', () => {
  it('uses the right server functions', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: [], error: null });
    const c = { rpc } as never;
    await listSettings(c);
    expect(rpc).toHaveBeenCalledWith('operator_settings_list');
    await listFilters(c);
    expect(rpc).toHaveBeenCalledWith('operator_filter_list');
    await saveSetting(c, 'xp_signup', 12, 'because');
    expect(rpc).toHaveBeenCalledWith('operator_set_setting', { p_key: 'xp_signup', p_value: 12, p_reason: 'because' });
    await removeFilter(c, 'word', 'badword', 'false positive');
    expect(rpc).toHaveBeenCalledWith('operator_filter_remove', { p_kind: 'word', p_value: 'badword', p_reason: 'false positive' });
  });
  it('gives empty lists or false on errors', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { message: 'x' } });
    expect(await listSettings({ rpc } as never)).toEqual([]);
    expect(await saveSetting({ rpc } as never, 'k', 1, 'reason')).toBe(false);
  });
});

describe('OperatorSettings', () => {
  it('shows the allowed range and the default in words', () => {
    render(<OperatorSettings {...actions()} />);
    expect(screen.getByText(s.range(0, 50, 10))).toBeTruthy();
  });
  it('will not save without a reason of 5 characters', () => {
    const a = actions();
    render(<OperatorSettings {...a} />);
    fireEvent.change(screen.getByLabelText(s.valueLabel(LABEL)), { target: { value: '12' } });
    fireEvent.click(screen.getByRole('button', { name: s.save(LABEL) }));
    expect(a.onSave).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toBe(s.needReason);
  });
  it('will not save a value outside the range', () => {
    const a = actions();
    render(<OperatorSettings {...a} />);
    fireEvent.change(screen.getByLabelText(s.valueLabel(LABEL)), { target: { value: '99' } });
    fireEvent.change(screen.getByLabelText(s.reasonLabel(LABEL)), { target: { value: 'quieter week' } });
    fireEvent.click(screen.getByRole('button', { name: s.save(LABEL) }));
    expect(a.onSave).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toBe(s.outOfRange(0, 50));
  });
  it('saves a valid value with a reason', async () => {
    const a = actions();
    render(<OperatorSettings {...a} />);
    fireEvent.change(screen.getByLabelText(s.valueLabel(LABEL)), { target: { value: '12' } });
    fireEvent.change(screen.getByLabelText(s.reasonLabel(LABEL)), { target: { value: 'quieter week' } });
    fireEvent.click(screen.getByRole('button', { name: s.save(LABEL) }));
    await waitFor(() => expect(a.onSave).toHaveBeenCalledWith('xp_signup', 12, 'quieter week'));
  });
  it('removes a filtered word only with a reason', async () => {
    const a = actions();
    render(<OperatorSettings {...a} />);
    fireEvent.click(screen.getByRole('button', { name: s.removeFilter('badword') }));
    expect(a.onRemoveFilter).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText(s.filterReasonLabel('badword')), { target: { value: 'false positive' } });
    fireEvent.click(screen.getByRole('button', { name: s.removeFilter('badword') }));
    await waitFor(() => expect(a.onRemoveFilter).toHaveBeenCalledWith('word', 'badword', 'false positive'));
  });
});
