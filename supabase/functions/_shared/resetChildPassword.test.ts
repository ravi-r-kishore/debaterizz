import { describe, expect, it, vi } from 'vitest';
import { resetChildPassword, type ResetChildPasswordDeps } from './resetChildPassword';

function deps(over: Partial<ResetChildPasswordDeps> = {}): ResetChildPasswordDeps {
  return {
    callerId: 'parent-1',
    isParentOfChild: vi.fn().mockResolvedValue(true),
    setPassword: vi.fn().mockResolvedValue(true),
    endSessions: vi.fn().mockResolvedValue(undefined),
    recordAudit: vi.fn().mockResolvedValue(undefined),
    ...over,
  };
}
const body = { childId: 'child-1', newPassword: 'a-long-enough-pw' };

describe('resetChildPassword', () => {
  it('resets, ends the child sessions and writes an audit row', async () => {
    const d = deps();
    expect(await resetChildPassword(d, body)).toEqual({ status: 200 });
    expect(d.isParentOfChild).toHaveBeenCalledWith('parent-1', 'child-1');
    expect(d.setPassword).toHaveBeenCalledWith('child-1', 'a-long-enough-pw');
    expect(d.endSessions).toHaveBeenCalledWith('child-1');
    expect(d.recordAudit).toHaveBeenCalledWith('parent-1', 'reset_child_password', 'profiles:child-1');
  });
  it('refuses a caller who is not signed in', async () => {
    const d = deps({ callerId: null });
    expect((await resetChildPassword(d, body)).status).toBe(401);
    expect(d.setPassword).not.toHaveBeenCalled();
  });
  it('refuses a parent who does not own the child, with the same answer as an unknown child', async () => {
    const d = deps({ isParentOfChild: vi.fn().mockResolvedValue(false) });
    const r = await resetChildPassword(d, body);
    expect(r.status).toBe(403);
    expect(d.setPassword).not.toHaveBeenCalled();
    expect(d.recordAudit).not.toHaveBeenCalled();
  });
  it('ignores a parent id sent in the body', async () => {
    const d = deps();
    await resetChildPassword(d, { ...body, parentId: 'someone-else', callerId: 'someone-else' });
    expect(d.isParentOfChild).toHaveBeenCalledWith('parent-1', 'child-1');
  });
  it('rejects bad input without touching anything', async () => {
    for (const bad of [null, {}, { childId: 5, newPassword: 'a-long-enough-pw' }, { childId: 'c', newPassword: 'short' }, { childId: 'c', newPassword: 'x'.repeat(73) }]) {
      const d = deps();
      expect((await resetChildPassword(d, bad)).status).toBe(400);
      expect(d.isParentOfChild).not.toHaveBeenCalled();
    }
  });
  it('reports a failed update and writes no audit row', async () => {
    const d = deps({ setPassword: vi.fn().mockResolvedValue(false) });
    expect((await resetChildPassword(d, body)).status).toBe(500);
    expect(d.recordAudit).not.toHaveBeenCalled();
  });
  it('never puts the password in an error or audit value', async () => {
    const d = deps({ setPassword: vi.fn().mockResolvedValue(false) });
    expect(JSON.stringify(await resetChildPassword(d, body))).not.toContain('a-long-enough-pw');
  });
});
