import { describe, expect, it, vi } from 'vitest';
import { createChild, childEmail, bandForGrade, parseInput, type CreateChildDeps } from './createChild';

const good = { displayName: 'Test Student 9', grade: 7, school: 'Fake School', username: 'Test_Kid9', password: 'longenough1' };

function deps(over: Partial<CreateChildDeps> = {}): CreateChildDeps {
  return {
    callerId: 'parent-1',
    getParent: vi.fn().mockResolvedValue({ isRegisteredParent: true, childCount: 0 }),
    createAuthUser: vi.fn().mockResolvedValue({ id: 'child-1' }),
    deleteAuthUser: vi.fn().mockResolvedValue(undefined),
    insertChild: vi.fn().mockResolvedValue(true),
    ...over,
  };
}

describe('createChild', () => {
  it('creates a pending child under the verified caller, with an internal address', async () => {
    const d = deps();
    expect(await createChild(d, good)).toEqual({ status: 201, childId: 'child-1' });
    expect(d.createAuthUser).toHaveBeenCalledWith('test_kid9@children.debaterizz.invalid', 'longenough1');
    expect(d.insertChild).toHaveBeenCalledWith(expect.objectContaining({ parentId: 'parent-1', band: 'junior', grade: 7 }));
  });
  it('ignores any parent or family id in the body: the caller id is the only family', async () => {
    const d = deps();
    await createChild(d, { ...good, parentId: 'someone-else', parent_id: 'x', familyId: 'y' });
    expect(d.insertChild).toHaveBeenCalledWith(expect.objectContaining({ parentId: 'parent-1' }));
  });
  it('refuses when not signed in, not a registered parent, or unknown', async () => {
    expect((await createChild(deps({ callerId: null }), good)).status).toBe(401);
    const notParent = deps({ getParent: vi.fn().mockResolvedValue({ isRegisteredParent: false, childCount: 0 }) });
    expect((await createChild(notParent, good)).status).toBe(403);
    expect(notParent.createAuthUser).not.toHaveBeenCalled();
    const unknown = deps({ getParent: vi.fn().mockResolvedValue(null) });
    expect((await createChild(unknown, good)).status).toBe(403);
  });
  it.each([
    ['grade 4', { grade: 4 }],
    ['grade 13', { grade: 13 }],
    ['fractional grade', { grade: 7.5 }],
    ['string grade', { grade: '7' }],
    ['short username', { username: 'ab' }],
    ['username with @', { username: 'a@b.com' }],
    ['short password', { password: 'short' }],
    ['empty name', { displayName: '  ' }],
    ['long name', { displayName: 'x'.repeat(41) }],
    ['long school', { school: 'x'.repeat(81) }],
  ])('rejects %s without creating anything', async (_n, patch) => {
    const d = deps();
    expect((await createChild(d, { ...good, ...patch })).status).toBe(400);
    expect(d.createAuthUser).not.toHaveBeenCalled();
  });
  it('rejects a non-object body', async () => {
    expect((await createChild(deps(), null)).status).toBe(400);
    expect((await createChild(deps(), 'x')).status).toBe(400);
  });
  it('stops at the child limit', async () => {
    const d = deps({ getParent: vi.fn().mockResolvedValue({ isRegisteredParent: true, childCount: 6 }) });
    expect((await createChild(d, good)).status).toBe(403);
    expect(d.createAuthUser).not.toHaveBeenCalled();
  });
  it('reports a taken username and removes the auth user if the profile insert fails', async () => {
    expect((await createChild(deps({ createAuthUser: vi.fn().mockResolvedValue('exists') }), good)).status).toBe(409);
    const d = deps({ insertChild: vi.fn().mockResolvedValue(false) });
    expect((await createChild(d, good)).status).toBe(500);
    expect(d.deleteAuthUser).toHaveBeenCalledWith('child-1');
  });
  it('accepts Grade 5 (platform is Grades 5 to 12)', () => {
    expect(parseInput({ ...good, grade: 5 })).not.toBeNull();
  });
  it('maps grades to bands and never stores a real email', () => {
    expect(bandForGrade(5)).toBe('junior');
    expect(bandForGrade(8)).toBe('junior');
    expect(bandForGrade(9)).toBe('senior');
    expect(childEmail('kid')).toMatch(/\.invalid$/);
  });
});
