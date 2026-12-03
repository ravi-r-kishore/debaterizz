// T-060: WSDC presets and speech order (PRD 3.1, 3.2). No UI, no clock: plain data.

export type PresetName = 'standard' | 'short';
export type Side = 'prop' | 'opp';

export type Preset = {
  substantiveMs: number;
  replyMs: number;
  /** Protected time at each end of a substantive speech (PRD 3.2, a setting). */
  protectedMs: number;
};

export const PRESETS: Record<PresetName, Preset> = {
  standard: { substantiveMs: 5 * 60_000, replyMs: 3 * 60_000, protectedMs: 60_000 },
  short: { substantiveMs: 4 * 60_000, replyMs: 2 * 60_000, protectedMs: 30_000 },
};

export type Speech = {
  side: Side;
  kind: 'substantive' | 'reply';
  /** 1 to 3 for substantive speeches; 0 for a reply. */
  position: number;
  durationMs: number;
};

/** Prop 1, Opp 1, Prop 2, Opp 2, Prop 3, Opp 3, then replies with Opposition first. */
export function speechOrder(preset: PresetName): Speech[] {
  const p = PRESETS[preset];
  const out: Speech[] = [];
  for (const position of [1, 2, 3]) {
    out.push({ side: 'prop', kind: 'substantive', position, durationMs: p.substantiveMs });
    out.push({ side: 'opp', kind: 'substantive', position, durationMs: p.substantiveMs });
  }
  out.push({ side: 'opp', kind: 'reply', position: 0, durationMs: p.replyMs });
  out.push({ side: 'prop', kind: 'reply', position: 0, durationMs: p.replyMs });
  return out;
}
