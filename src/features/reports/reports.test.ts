import { describe, expect, it, vi } from 'vitest';
import { categoryOrder, reportItemTypes, reportStrings, submitReport } from './reports';

const failing = (code: string, message: string) => ({ rpc: vi.fn().mockResolvedValue({ data: null, error: { code, message } }) });

describe('submitReport', () => {
  it('sends the type, id, category and a trimmed note', async () => {
    const db = { rpc: vi.fn().mockResolvedValue({ data: 'id', error: null }) };
    expect(await submitReport(db, 'motion', 'm1', 'rude', '  hmm  ')).toBe('ok');
    expect(db.rpc).toHaveBeenCalledWith('submit_report', { p_type: 'motion', p_id: 'm1', p_category: 'rude', p_reason: 'hmm' });
  });
  it('sends no note rather than an empty one, and caps it at 500', async () => {
    const db = { rpc: vi.fn().mockResolvedValue({ data: 'id', error: null }) };
    await submitReport(db, 'link', 'l1', 'spam', '   ');
    expect(db.rpc.mock.calls[0]![1].p_reason).toBeNull();
    await submitReport(db, 'link', 'l1', 'spam', 'x'.repeat(900));
    expect(db.rpc.mock.calls[1]![1].p_reason).toHaveLength(500);
  });
  it('maps server refusals to friendly results', async () => {
    expect(await submitReport(failing('42501', 'you cannot report your own item'), 'motion', 'm', 'rude', '')).toBe('own');
    expect(await submitReport(failing('P0001', 'you already reported this'), 'motion', 'm', 'rude', '')).toBe('already');
    expect(await submitReport(failing('P0001', 'too many reports; try again later'), 'motion', 'm', 'rude', '')).toBe('tooMany');
    expect(await submitReport(failing('P0002', 'item not found'), 'motion', 'm', 'rude', '')).toBe('gone');
    expect(await submitReport(failing('XX000', 'boom'), 'motion', 'm', 'rude', '')).toBe('error');
  });
  it('has a label for every category and covers the item kinds the database accepts', () => {
    expect(categoryOrder).toHaveLength(10);
    for (const c of categoryOrder) expect(reportStrings.categories[c].length).toBeGreaterThan(3);
    expect(reportItemTypes).toContain('dossier_link');
  });
});
