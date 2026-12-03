// T-026b: rules and helpers for the set-password page. Nothing here logs or returns a password.
import type { SupabaseClient } from '@supabase/supabase-js';
import { authStrings as s } from './strings';

export const MIN_PASSWORD_LENGTH = 12;

/** A plain-text reason the pair is not acceptable, or undefined when it is fine. */
export function passwordProblem(password: string, again: string): string | undefined {
  if (password.length < MIN_PASSWORD_LENGTH) return s.setPasswordShort;
  if (password !== again) return s.setPasswordMismatch;
  return undefined;
}

export type Strength = 'weak' | 'okay' | 'strong';

/** A rough hint only. The length rule is the real gate. */
export function passwordStrength(password: string): Strength {
  if (password.length < MIN_PASSWORD_LENGTH) return 'weak';
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(password)).length;
  return password.length >= 16 || kinds >= 3 ? 'strong' : 'okay';
}

/** Council and operator accounts must set up the authenticator app next. */
export function destinationForRole(role: string | null | undefined): string {
  return role === 'council' || role === 'operator' ? '/enrol-authenticator' : '/me';
}

export async function currentRole(db: SupabaseClient): Promise<string | null> {
  const { data: u } = await db.auth.getSession();
  const id = u.session?.user.id;
  if (!id) return null;
  const { data } = await db.from('profiles').select('role').eq('id', id).maybeSingle();
  return (data as { role?: string } | null)?.role ?? null;
}

/** Returns true when saved. The server's message is dropped on purpose. */
export async function saveNewPassword(db: SupabaseClient, password: string): Promise<boolean> {
  const { error } = await db.auth.updateUser({ password });
  return !error;
}
