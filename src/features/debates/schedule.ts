// Data side of scheduling a debate. Times are stored in UTC and shown in IST (see ist.ts).
import type { SupabaseClient } from '@supabase/supabase-js';
import { istInputToIso } from './ist';
import type { strings } from './strings';

export type ScheduleResult = keyof typeof strings.results;
export type Preset = keyof typeof strings.presets;
type Db = Pick<SupabaseClient, 'rpc'>;

export interface DebateForm {
  motionId: string;
  preset: string;
  whenIst: string; // datetime-local text, read as IST
  judges: number;
}

function mapError(code: string | undefined): ScheduleResult {
  if (code === '42501') return 'not_allowed';
  if (code === '22023') return 'bad_input';
  if (code === 'P0001') return 'closed';
  return 'error';
}

/** Quick checks for a friendly message; the server repeats every one of them. */
export function checkForm(f: DebateForm, now: Date = new Date()): ScheduleResult | null {
  const iso = istInputToIso(f.whenIst);
  if (!f.motionId || !iso || new Date(iso) <= now) return 'bad_input';
  if (f.preset !== 'standard' && f.preset !== 'short') return 'bad_input';
  if (!Number.isInteger(f.judges) || f.judges < 1 || f.judges > 5) return 'bad_input';
  return null;
}

export async function scheduleDebate(db: Db, f: DebateForm): Promise<{ result: ScheduleResult; id?: string }> {
  const bad = checkForm(f);
  if (bad) return { result: bad };
  const { data, error } = await db.rpc('schedule_debate', {
    p_motion: f.motionId,
    p_preset: f.preset,
    p_starts_at: istInputToIso(f.whenIst),
    p_judges: f.judges,
  });
  if (error) return { result: mapError(error.code) };
  return { result: 'ok', id: String(data) };
}

export async function editDebate(db: Db, id: string, f: DebateForm): Promise<ScheduleResult> {
  const bad = checkForm(f);
  if (bad) return bad;
  const { error } = await db.rpc('edit_debate', {
    p_id: id,
    p_motion: f.motionId,
    p_preset: f.preset,
    p_starts_at: istInputToIso(f.whenIst),
    p_judges: f.judges,
  });
  return error ? mapError(error.code) : 'ok';
}

export async function cancelDebate(db: Db, id: string): Promise<ScheduleResult> {
  const { error } = await db.rpc('cancel_debate', { p_id: id });
  return error ? mapError(error.code) : 'ok';
}
