// Data side of parent sign-up (register_parent). Step 2 of docs/guide/CONSENT-FLOW.md.
import type { SupabaseClient } from '@supabase/supabase-js';
import { strings } from './strings';

export type RegisterResult = keyof typeof strings.results;

const known = new Set<string>(Object.keys(strings.results));

/** Email sign-up stays off until the email sender exists (HUMAN-TODO H-5). Google is the default path. */
export function emailSignupEnabled(raw: Record<string, unknown>): boolean {
  return raw.VITE_EMAIL_SIGNUP_ENABLED === 'true';
}

/** Calls the register_parent database function. The server checks the code and stores the declaration time. */
export async function registerParent(
  db: Pick<SupabaseClient, 'rpc'>,
  input: { displayName: string; declared: boolean; code: string },
): Promise<RegisterResult> {
  if (!input.declared) return 'declaration_required';
  const { data, error } = await db.rpc('register_parent', {
    p_display_name: input.displayName,
    p_declaration_version: strings.declarationVersion,
    p_code: input.code,
  });
  if (error || typeof data !== 'string' || !known.has(data)) return 'error';
  return data as RegisterResult;
}
