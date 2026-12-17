// Data side of parent sign-up (register_parent). Step 2 of docs/guide/CONSENT-FLOW.md.
import type { SupabaseClient } from '@supabase/supabase-js';
import { strings } from './strings';

export type RegisterResult = keyof typeof strings.results;

const known = new Set<string>(Object.keys(strings.results));

/** Email sign-up stays off until the email sender exists (HUMAN-TODO H-5). Google is the default path. */
export function emailSignupEnabled(raw: Record<string, unknown>): boolean {
  return raw.VITE_EMAIL_SIGNUP_ENABLED === 'true';
}

/**
 * "Continue with Microsoft" (Outlook, Hotmail, school Microsoft 365) shows only once a human has
 * switched on Supabase's Azure provider and set VITE_MICROSOFT_SIGNIN_ENABLED=true (HUMAN-TODO H-16).
 */
export function microsoftSigninEnabled(raw: Record<string, unknown>): boolean {
  return raw.VITE_MICROSOFT_SIGNIN_ENABLED === 'true';
}

/**
 * Calls register_parent(name, declaration). Registration is open (2026-12-17): no invite code.
 * The server stores the declaration time; the parent stays pending until the Operator checks the family.
 */
export async function registerParent(
  db: Pick<SupabaseClient, 'rpc'>,
  input: { displayName: string; declared: boolean },
): Promise<RegisterResult> {
  if (!input.declared) return 'declaration_required';
  const { data, error } = await db.rpc('register_parent', {
    p_display_name: input.displayName,
    p_declaration_version: strings.declarationVersion,
  });
  if (error || typeof data !== 'string' || !known.has(data)) return 'error';
  return data as RegisterResult;
}
