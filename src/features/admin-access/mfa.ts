// T-026c: authenticator (TOTP) helpers. Nothing here logs. The secret lives only in component
// state while the enrol screen is open; server error text is never passed on to the page.
import type { SupabaseClient } from '@supabase/supabase-js';
import { adminRouteDecision, type AdminDecision, type AssuranceLevel } from './adminAccess';

export const validCode = (code: string) => /^\d{6}$/.test(code.trim());

/** Only paths on this site. Anything else goes home. */
export function safeNext(next: string | null | undefined): string {
  return next && /^\/(?![/\\])/.test(next) ? next : '/';
}

export interface Standing {
  role: string | null;
  aal: AssuranceLevel;
  hasFactor: boolean;
}

/** T-177: test-only switch. The database decides (setting on AND sample email); an error means no bypass. */
async function testBypass(db: SupabaseClient): Promise<boolean> {
  try {
    const { data, error } = await db.rpc('test_mfa_bypass');
    return !error && data === true;
  } catch {
    return false;
  }
}

export async function loadStanding(db: SupabaseClient): Promise<Standing> {
  const { data: s } = await db.auth.getSession();
  const id = s.session?.user.id;
  if (!id) return { role: null, aal: null, hasFactor: false };
  const [{ data: p }, { data: a }, bypass] = await Promise.all([
    db.from('profiles').select('role').eq('id', id).maybeSingle(),
    db.auth.mfa.getAuthenticatorAssuranceLevel(),
    testBypass(db),
  ]);
  return {
    role: (p as { role?: string } | null)?.role ?? null,
    aal: bypass
      ? 'aal2'
      : a?.currentLevel === 'aal2'
        ? 'aal2'
        : a?.currentLevel === 'aal1'
          ? 'aal1'
          : null,
    hasFactor: a?.nextLevel === 'aal2',
  };
}

export type GuardResult = 'pass' | 'enrol' | 'verify';

/** Only an admin below aal2 is redirected. Everyone else is left to the page's own gate and the database. */
export function guardResult(st: Standing, need: 'council' | 'operator'): GuardResult {
  const d: AdminDecision = adminRouteDecision(st.role, st.aal, need);
  if (d !== 'enrol_authenticator') return 'pass';
  return st.hasFactor ? 'verify' : 'enrol';
}

export const isAdminRole = (role: string | null) => role === 'council' || role === 'operator';

export interface Enrolment {
  factorId: string;
  qr: string;
  secret: string;
}

export async function startEnrolment(db: SupabaseClient): Promise<Enrolment | null> {
  const { data, error } = await db.auth.mfa.enroll({ factorType: 'totp' });
  if (error || !data) return null;
  return { factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret };
}

/** Challenge and verify in one go. True when the session is now aal2. */
export async function checkCode(db: SupabaseClient, factorId: string, code: string) {
  const { error } = await db.auth.mfa.challengeAndVerify({ factorId, code: code.trim() });
  return !error;
}

export const validRecoveryCode = (code: string) =>
  /^[a-z0-9]{4}(-?[a-z0-9]{4}){3}$/i.test(code.trim());

/** Asks the server to use one recovery code. On success the old authenticator is gone. Never gives aal2. */
export async function redeemRecoveryCode(db: SupabaseClient, code: string): Promise<boolean> {
  const { error } = await db.functions.invoke('use-recovery-code', { body: { code: code.trim() } });
  return !error;
}

export async function verifiedFactorId(db: SupabaseClient): Promise<string | null> {
  const { data } = await db.auth.mfa.listFactors();
  return data?.totp?.[0]?.id ?? null;
}
