// Data side of the mentor application (apply_mentor).
import type { SupabaseClient } from '@supabase/supabase-js';
import { mentorStrings } from './strings';

export type ApplyResult =
  | 'ok'
  | 'email_not_verified'
  | 'institutional_email_required'
  | 'conduct_required'
  | 'name_required'
  | 'institution_required'
  | 'already_applied'
  | 'error';

const known = ['ok', 'email_not_verified', 'institutional_email_required', 'conduct_required', 'name_required', 'institution_required', 'already_applied'];

/** The server checks the email domain, verification and duplicates. */
export async function applyMentor(supabase: SupabaseClient, name: string, institution: string): Promise<ApplyResult> {
  const { data, error } = await supabase.rpc('apply_mentor', {
    p_display_name: name,
    p_institution: institution,
    p_conduct_version: mentorStrings.conductVersion,
  });
  return !error && typeof data === 'string' && known.includes(data) ? (data as ApplyResult) : 'error';
}
