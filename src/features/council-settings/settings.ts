// Data side of the council settings page. The database enforces each setting's allowed range.
import { getSupabase } from '../../lib/supabase';

export interface CouncilSetting {
  key: string;
  label: string;
  value: number;
  min: number;
  max: number;
  def: number;
}

const int = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

export function parseSettings(raw: unknown): CouncilSetting[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((r) => {
    const o = (r ?? {}) as Record<string, unknown>;
    return {
      key: String(o.key ?? ''),
      label: String(o.label ?? ''),
      value: int(o.value),
      min: int(o.min_val),
      max: int(o.max_val),
      def: int(o.default_val),
    };
  });
}

// The server enforces the limits and the slow-mode gap of 1 to 4; this only saves a round trip.
export function valueError(s: CouncilSetting, v: number): boolean {
  if (!Number.isInteger(v) || v < s.min || v > s.max) return true;
  return s.key === 'chat_slow_mode_seconds' && v >= 1 && v <= 4;
}

export async function loadSettings(): Promise<CouncilSetting[]> {
  const { data, error } = await getSupabase().rpc('council_settings');
  if (error) throw error;
  return parseSettings(data);
}

export async function saveSetting(key: string, value: number): Promise<void> {
  const { error } = await getSupabase().rpc('council_set_setting', { p_key: key, p_value: value });
  if (error) throw error;
}

export async function loadWords(): Promise<string[]> {
  const { data, error } = await getSupabase().rpc('council_filter_list');
  if (error) throw error;
  return ((data ?? []) as { word: string }[]).map((r) => r.word);
}

export async function addWord(word: string): Promise<void> {
  const { error } = await getSupabase().rpc('council_filter_add', { p_word: word });
  if (error) throw error;
}

export async function loadDomains(): Promise<string[]> {
  const { data, error } = await getSupabase().from('blocked_domains').select('domain').order('domain');
  if (error) throw error;
  return ((data ?? []) as { domain: string }[]).map((r) => r.domain);
}

export function cleanDomain(domain: string): string {
  return domain.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/[/?#].*$/, '');
}

export async function addDomain(domain: string): Promise<void> {
  const sb = getSupabase();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) throw new Error('not signed in');
  const { error } = await sb.from('blocked_domains').insert({ domain: cleanDomain(domain), added_by: auth.user.id });
  if (error) throw error;
}
