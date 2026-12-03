import { describe, expect, it, vi } from 'vitest';
import { hashRecoveryCode, useRecoveryCode, type RecoveryCodeDeps } from './recoveryCode';
// @ts-expect-error plain .mjs tool without types
import { hashCode } from '../../../tools/bootstrap-admin-lib.mjs';

function deps(over: Partial<RecoveryCodeDeps> = {}): RecoveryCodeDeps {
  return {
    callerId: 'admin-1',
    consume: vi.fn().mockResolvedValue('ok'),
    removeFactors: vi.fn().mockResolvedValue(true),
    ...over,
  };
}
const body = { code: 'abcd-efgh-jkmn-pqrs' };

describe('useRecoveryCode', () => {
  it('hashes the same way as the bootstrap tool', async () => {
    expect(await hashRecoveryCode('ABCD-efgh-jkmn-pqrs')).toBe(hashCode('abcd-efgh-jkmn-pqrs'));
  });
  it('consumes the code, then removes the factors', async () => {
    const d = deps();
    expect(await useRecoveryCode(d, body)).toEqual({ status: 200 });
    expect(d.consume).toHaveBeenCalledWith('admin-1', hashCode(body.code));
    expect(d.removeFactors).toHaveBeenCalledWith('admin-1');
  });
  it('refuses a caller who is not signed in', async () => {
    const d = deps({ callerId: null });
    expect((await useRecoveryCode(d, body)).status).toBe(401);
    expect(d.consume).not.toHaveBeenCalled();
  });
  it('ignores an id sent in the body', async () => {
    const d = deps();
    await useRecoveryCode(d, { ...body, callerId: 'x', profileId: 'x' });
    expect(d.consume).toHaveBeenCalledWith('admin-1', expect.any(String));
  });
  it('rejects a badly shaped code without touching the database', async () => {
    const d = deps();
    expect((await useRecoveryCode(d, { code: 'short' })).status).toBe(400);
    expect((await useRecoveryCode(d, {})).status).toBe(400);
    expect(d.consume).not.toHaveBeenCalled();
  });
  it('keeps the authenticator when the code is wrong or locked', async () => {
    const wrong = deps({ consume: vi.fn().mockResolvedValue('wrong') });
    expect((await useRecoveryCode(wrong, body)).status).toBe(400);
    expect(wrong.removeFactors).not.toHaveBeenCalled();
    const locked = deps({ consume: vi.fn().mockResolvedValue('locked') });
    expect((await useRecoveryCode(locked, body)).status).toBe(429);
    expect(locked.removeFactors).not.toHaveBeenCalled();
  });
  it('reports a plain error when the factors cannot be removed', async () => {
    expect(
      (await useRecoveryCode(deps({ removeFactors: vi.fn().mockResolvedValue(false) }), body))
        .status,
    ).toBe(500);
  });
});
