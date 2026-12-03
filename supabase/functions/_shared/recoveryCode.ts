// T-026d: logic for the use-recovery-code function (Deno and Node safe; outside calls go through `deps`).
// The caller must already be signed in with their password. A good code only removes the lost
// authenticator factor so a new one can be enrolled. It never returns a session and never gives aal2.

export type RecoveryCodeDeps = {
  /** Verified id from the caller's JWT. Never taken from the request body. */
  callerId: string | null;
  /** Calls consume_recovery_code. */
  consume(profileId: string, hash: string): Promise<'ok' | 'wrong' | 'locked'>;
  /** Removes every TOTP factor of the account. */
  removeFactors(profileId: string): Promise<boolean>;
};

export type RecoveryCodeResult = { status: 200 } | { status: 400 | 401 | 429 | 500; error: string };

/** Same recipe as tools/bootstrap-admin-lib.mjs hashCode: sha256 of the code without dashes, lower case. */
export async function hashRecoveryCode(code: string): Promise<string> {
  const bytes = new TextEncoder().encode(code.replace(/-/g, '').toLowerCase());
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function useRecoveryCode(
  deps: RecoveryCodeDeps,
  raw: unknown,
): Promise<RecoveryCodeResult> {
  if (deps.callerId === null) return { status: 401, error: 'Please sign in.' };
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const code = r.code;
  if (typeof code !== 'string' || !/^[a-z0-9]{4}(-?[a-z0-9]{4}){3}$/i.test(code.trim())) {
    return { status: 400, error: 'That does not look like a recovery code.' };
  }
  const outcome = await deps.consume(deps.callerId, await hashRecoveryCode(code.trim()));
  if (outcome === 'locked') return { status: 429, error: 'Too many tries. Please wait an hour.' };
  if (outcome === 'wrong') return { status: 400, error: 'That code did not work.' };
  if (!(await deps.removeFactors(deps.callerId))) {
    return {
      status: 500,
      error: 'Could not reset the authenticator. Ask the other adult for help.',
    };
  }
  return { status: 200 };
}
