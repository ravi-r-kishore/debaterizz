// Data side of "Add your child": checks the form, then calls the create-child Edge Function.
// The server checks everything again (supabase/functions/_shared/createChild.ts).
import type { SupabaseClient } from '@supabase/supabase-js';
import { addChildStrings as s } from './strings';

export interface ChildForm {
  displayName: string;
  grade: number | null;
  school: string;
  username: string;
  password: string;
}
export type ChildErrors = Partial<Record<'displayName' | 'grade' | 'school' | 'username' | 'password', string>>;
export type AddResult = { ok: true; childId: string } | { ok: false; reason: keyof typeof s.results };

export const GRADES = [5, 6, 7, 8, 9, 10, 11, 12] as const;

export function validateChild(f: ChildForm): ChildErrors {
  const e: ChildErrors = {};
  const name = f.displayName.trim();
  if (name.length < 1 || name.length > 40) e.displayName = s.errors.name;
  if (f.grade === null || !GRADES.includes(f.grade as (typeof GRADES)[number])) e.grade = s.errors.grade;
  if (f.school.trim().length > 80) e.school = s.errors.school;
  if (!/^[a-z0-9_]{3,20}$/i.test(f.username.trim())) e.username = s.errors.username;
  if (f.password.length < 8 || f.password.length > 72) e.password = s.errors.password;
  return e;
}

/** Maps the function's HTTP status to a friendly reason. The password is sent once and never kept. */
export async function addChild(db: Pick<SupabaseClient, 'functions'>, f: ChildForm): Promise<AddResult> {
  const { data, error } = await db.functions.invoke('create-child', {
    body: {
      displayName: f.displayName.trim(),
      grade: f.grade,
      school: f.school.trim(),
      username: f.username.trim().toLowerCase(),
      password: f.password,
    },
  });
  if (!error && data && typeof (data as { childId?: unknown }).childId === 'string') {
    return { ok: true, childId: (data as { childId: string }).childId };
  }
  const status = (error as { context?: { status?: number } } | null)?.context?.status;
  if (status === 409) return { ok: false, reason: 'taken' };
  if (status === 403) {
    const body = await (error as { context?: Response }).context?.json?.().catch(() => null);
    return { ok: false, reason: /limit/i.test(String(body?.error ?? '')) ? 'limit' : 'not_parent' };
  }
  return { ok: false, reason: 'error' };
}
