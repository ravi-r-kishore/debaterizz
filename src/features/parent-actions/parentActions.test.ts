import { describe, expect, it, vi } from 'vitest';
import { renameChild, resetChildPassword } from './parentActions';

describe('parent actions client', () => {
  it('renames through the server and maps answers', async () => {
    const ok = { rpc: vi.fn().mockResolvedValue({ data: 'ok', error: null }) };
    expect(await renameChild(ok as never, 'c1', 'New')).toBe('ok');
    expect(ok.rpc).toHaveBeenCalledWith('set_child_display_name', { p_child: 'c1', p_name: 'New' });
    const odd = { rpc: vi.fn().mockResolvedValue({ data: 'weird', error: null }) };
    const bad = { rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'x' } }) };
    expect(await renameChild(odd as never, 'c1', 'N')).toBe('error');
    expect(await renameChild(bad as never, 'c1', 'N')).toBe('error');
  });
  it('does not call the function for a weak password', async () => {
    const invoke = vi.fn();
    expect(await resetChildPassword({ functions: { invoke } } as never, 'c1', 'short')).toBe('password_rules');
    expect(invoke).not.toHaveBeenCalled();
  });
  it('calls reset-child-password and reports failure', async () => {
    const invoke = vi.fn().mockResolvedValue({ data: { ok: true }, error: null });
    expect(await resetChildPassword({ functions: { invoke } } as never, 'c1', 'long-enough-pw')).toBe('ok');
    expect(invoke).toHaveBeenCalledWith('reset-child-password', { body: { childId: 'c1', newPassword: 'long-enough-pw' } });
    const failing = { functions: { invoke: vi.fn().mockResolvedValue({ data: null, error: { message: 'x' } }) } };
    expect(await resetChildPassword(failing as never, 'c1', 'long-enough-pw')).toBe('error');
  });
});
