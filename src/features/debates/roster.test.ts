import { describe, expect, it, vi } from 'vitest';
import { applyToDebate, assignRole, seatLabel, unassignRole, withdrawSignup } from './roster';

const db = (error: { code: string } | null) => ({ rpc: vi.fn().mockResolvedValue({ data: null, error }) });

describe('roster client', () => {
  it('applies with a side only for speakers', async () => {
    const d = db(null);
    expect(await applyToDebate(d as never, 'x', 'speaker', 'prop')).toBe('ok');
    expect(d.rpc).toHaveBeenCalledWith('apply_to_debate', { p_debate: 'x', p_kind: 'speaker', p_side: 'prop' });
    expect(await applyToDebate(d as never, 'x', 'watcher', 'prop')).toBe('bad_input');
    expect(d.rpc).toHaveBeenCalledTimes(1);
  });
  it('maps server error codes to friendly results', async () => {
    expect(await withdrawSignup(db({ code: '42501' }) as never, 'x')).toBe('not_allowed');
    expect(await withdrawSignup(db({ code: '22023' }) as never, 'x')).toBe('bad_input');
    expect(await withdrawSignup(db({ code: 'P0001' }) as never, 'x')).toBe('closed');
    expect(await withdrawSignup(db({ code: 'XX' }) as never, 'x')).toBe('error');
  });
  it('a speaker assignment needs a seat; other roles send no seat', async () => {
    const d = db(null);
    expect(await assignRole(d as never, 'x', 'u', 'speaker', null)).toBe('bad_input');
    await assignRole(d as never, 'x', 'u', 'moderator', { side: 'prop', position: 1 });
    expect(d.rpc).toHaveBeenCalledWith('assign_role', { p_debate: 'x', p_user: 'u', p_role: 'moderator', p_side: null, p_position: null });
    expect(await unassignRole(db(null) as never, 'x', 'u')).toBe('ok');
  });
  it('labels seats', () => {
    expect(seatLabel('prop', 2)).toBe('Prop 2');
    expect(seatLabel('opp', 1)).toBe('Opp 1');
  });
});
