// Parent actions on a child: rename, and reset the password through the reset-child-password function.
import type { SupabaseClient } from '@supabase/supabase-js';
import { strings } from './strings';

export type RenameResult = keyof typeof strings.rename;
export type ResetResult = keyof typeof strings.reset;

/** The server checks the caller is this child's parent and writes the audit row. */
export async function renameChild(db: Pick<SupabaseClient, 'rpc'>, childId: string, name: string): Promise<RenameResult> {
  const { data, error } = await db.rpc('set_child_display_name', { p_child: childId, p_name: name });
  if (error) return 'error';
  return data === 'ok' || data === 'name_invalid' ? data : 'error';
}

/** Runs the reset-child-password function. The new password is sent once and never stored by the app. */
export async function resetChildPassword(
  db: Pick<SupabaseClient, 'functions'>,
  childId: string,
  newPassword: string,
): Promise<ResetResult> {
  if (newPassword.length < 8 || newPassword.length > 72) return 'password_rules';
  const { error } = await db.functions.invoke('reset-child-password', { body: { childId, newPassword } });
  return error ? 'error' : 'ok';
}
