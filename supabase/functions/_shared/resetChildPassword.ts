// T-025: logic for the reset-child-password function (Deno and Node safe; outside calls go through `deps`).
// The parent is always the verified caller. A parent id in the body is ignored. The password is
// never logged, returned or written to the audit row.

export type ResetChildPasswordDeps = {
  /** Verified id from the caller's JWT. Never taken from the request body. */
  callerId: string | null;
  isParentOfChild(parentId: string, childId: string): Promise<boolean>;
  setPassword(childId: string, password: string): Promise<boolean>;
  endSessions(childId: string): Promise<void>;
  recordAudit(parentId: string, action: 'reset_child_password', target: string): Promise<void>;
};

export type ResetChildPasswordResult = { status: 200 } | { status: 400 | 401 | 403 | 500; error: string };

export async function resetChildPassword(deps: ResetChildPasswordDeps, raw: unknown): Promise<ResetChildPasswordResult> {
  if (deps.callerId === null) return { status: 401, error: 'Please sign in.' };
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const childId = r.childId;
  const password = r.newPassword;
  if (typeof childId !== 'string' || childId.length < 1 || childId.length > 64) {
    return { status: 400, error: 'Something is missing. Please try again.' };
  }
  if (typeof password !== 'string' || password.length < 8 || password.length > 72) {
    return { status: 400, error: 'The new password must be 8 to 72 characters.' };
  }
  if (!(await deps.isParentOfChild(deps.callerId, childId))) {
    return { status: 403, error: 'You can only reset the password of your own child.' };
  }
  if (!(await deps.setPassword(childId, password))) {
    return { status: 500, error: 'Could not change the password. Please try again.' };
  }
  await deps.endSessions(childId);
  await deps.recordAudit(deps.callerId, 'reset_child_password', `profiles:${childId}`);
  return { status: 200 };
}
