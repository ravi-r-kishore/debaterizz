// Data side of mentor approvals: the council recommends, the Operator decides.
import type { SupabaseClient } from '@supabase/supabase-js';

export type PendingMentor = {
  profile_id: string;
  display_name: string;
  institution: string;
  email_domain: string;
  applied_at: string;
  recommended: boolean;
  recommend_note: string | null;
};

export async function listPending(c: SupabaseClient): Promise<PendingMentor[]> {
  const { data, error } = await c.rpc('pending_mentors');
  return !error && Array.isArray(data) ? (data as PendingMentor[]) : [];
}

export async function recommendMentor(c: SupabaseClient, id: string, note: string): Promise<boolean> {
  const { error } = await c.rpc('recommend_mentor', { p_profile: id, p_note: note });
  return !error;
}

export async function decideMentor(c: SupabaseClient, id: string, decision: 'approve' | 'decline', note: string): Promise<boolean> {
  const { error } = await c.rpc('decide_mentor', { p_profile: id, p_decision: decision, p_note: note });
  return !error;
}
