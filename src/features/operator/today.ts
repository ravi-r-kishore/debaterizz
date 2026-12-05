// Data side of the Operator's Today screen: card counts, ages and free-plan health gauges.
import { getSupabase } from '../../lib/supabase';
import { operatorStrings as t } from './strings';

export type GaugeLevel = 'ok' | 'amber' | 'red' | 'unknown';
export interface Gauge {
  id: 'db' | 'users' | 'realtime' | 'emails' | 'builds' | 'backup' | 'keepalive';
  label: string;
  valueText: string;
  level: GaugeLevel;
}

export interface Health {
  dbBytes: number | null;
  monthlyActive: number | null;
  realtimeMessages: number | null;
  emailsToday: number | null;
  builds: number | null;
  lastBackup: string | null;
  lastKeepalive: string | null;
}

export interface OperatorToday {
  pendingFamilies: number;
  pendingOldestHours: number;
  escalations: number;
  escalationsOldestHours: number;
  hidden: number;
  hiddenOldestHours: number;
  dataRequests: number | null;
  dataRequestsDueDays: number | null;
  mentorApplications: number;
  reportsOver48h: number;
  councilActive: number;
  councilTotal: number;
  away: { me: string | null; other: string | null };
  health: Health;
}

// Free-plan limits (PRD 10.1, OPERATOR-CONSOLE O-21). Amber at 70%, red at 90%.
export const LIMITS = {
  dbBytes: 500 * 1024 * 1024,
  monthlyUsers: 50_000,
  realtimeMessages: 2_000_000,
  emailsPerDay: 500,
  buildsPerMonth: 500,
};
const HOUR = 3600_000;
const DAY = 24 * HOUR;

export function gaugeLevel(ratio: number): GaugeLevel {
  if (ratio >= 0.9) return 'red';
  if (ratio >= 0.7) return 'amber';
  return 'ok';
}

export function ageLabel(hours: number): string {
  if (hours < 1) return t.underHour;
  if (hours < 48) return t.hours(hours);
  return t.days(Math.floor(hours / 24));
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const numOrNull = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const strOrNull = (v: unknown) => (typeof v === 'string' && v ? v : null);
const obj = (v: unknown) => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});

// The server decides what is true. This only shapes the answer; anything odd reads as zero or "not tracked".
export function parseOperatorToday(raw: unknown): OperatorToday {
  const r = obj(raw);
  const h = obj(r.health);
  const a = obj(r.away);
  return {
    pendingFamilies: num(r.pending_families),
    pendingOldestHours: num(r.pending_oldest_hours),
    escalations: num(r.escalations),
    escalationsOldestHours: num(r.escalations_oldest_hours),
    hidden: num(r.hidden),
    hiddenOldestHours: num(r.hidden_oldest_hours),
    dataRequests: numOrNull(r.data_requests),
    dataRequestsDueDays: numOrNull(r.data_requests_due_days),
    mentorApplications: num(r.mentor_applications),
    reportsOver48h: num(r.reports_over_48h),
    councilActive: num(r.council_active),
    councilTotal: num(r.council_total),
    away: { me: strOrNull(a.me), other: strOrNull(a.other) },
    health: {
      dbBytes: numOrNull(h.db_bytes),
      monthlyActive: numOrNull(h.monthly_active),
      realtimeMessages: numOrNull(h.realtime_messages),
      emailsToday: numOrNull(h.emails_today),
      builds: numOrNull(h.builds),
      lastBackup: strOrNull(h.last_backup),
      lastKeepalive: strOrNull(h.last_keepalive),
    },
  };
}

function usage(id: Gauge['id'], label: string, value: number | null, limit: number, text: (v: number) => string): Gauge {
  if (value === null) return { id, label, valueText: t.notTracked, level: 'unknown' };
  return { id, label, valueText: `${text(value)} of ${text(limit)}`, level: gaugeLevel(value / limit) };
}

function heartbeat(id: 'backup' | 'keepalive', label: string, at: string | null, now: Date, amberDays: number | null, redDays: number): Gauge {
  // A job that has never reported is a problem, not an unknown: the Operator needs to see it.
  if (!at) return { id, label, valueText: t.never, level: 'red' };
  const ageMs = now.getTime() - new Date(at).getTime();
  const level: GaugeLevel = ageMs > redDays * DAY ? 'red' : amberDays !== null && ageMs >= amberDays * DAY ? 'amber' : 'ok';
  return { id, label, valueText: t.ago(ageLabel(Math.floor(ageMs / HOUR))), level };
}

export function healthGauges(h: Health, now: Date): Gauge[] {
  const mb = (v: number) => `${Math.round(v / (1024 * 1024))} MB`;
  const n = (v: number) => v.toLocaleString('en-IN');
  return [
    usage('db', t.gauges.db, h.dbBytes, LIMITS.dbBytes, mb),
    usage('users', t.gauges.users, h.monthlyActive, LIMITS.monthlyUsers, n),
    usage('realtime', t.gauges.realtime, h.realtimeMessages, LIMITS.realtimeMessages, n),
    usage('emails', t.gauges.emails, h.emailsToday, LIMITS.emailsPerDay, n),
    usage('builds', t.gauges.builds, h.builds, LIMITS.buildsPerMonth, n),
    heartbeat('backup', t.gauges.backup, h.lastBackup, now, null, 8), // red after 8 days (O-100)
    heartbeat('keepalive', t.gauges.keepalive, h.lastKeepalive, now, 5, 6), // the project pauses after 7 quiet days (O-101)
  ];
}

export async function loadOperatorToday(): Promise<OperatorToday> {
  const { data, error } = await getSupabase().rpc('operator_today');
  if (error) throw error;
  return parseOperatorToday(data);
}

export async function setOperatorAway(until: string | null): Promise<void> {
  const { error } = await getSupabase().rpc('operator_set_away', { p_until: until });
  if (error) throw error;
}

export interface AccessEntry {
  id: number;
  usedOn: string;
  service: string;
  reason: string;
  changed: string | null;
}
export interface AccessInput {
  usedOn: string;
  service: string;
  reason: string;
  changed: string;
}

export async function loadAccessLog(): Promise<AccessEntry[]> {
  const { data, error } = await getSupabase().rpc('admin_access_list');
  if (error) throw error;
  return ((data ?? []) as Record<string, unknown>[]).map((r) => ({
    id: Number(r.id),
    usedOn: String(r.used_on ?? ''),
    service: String(r.service ?? ''),
    reason: String(r.reason ?? ''),
    changed: typeof r.changed === 'string' ? r.changed : null,
  }));
}

export async function recordAccess(i: AccessInput): Promise<void> {
  const { error } = await getSupabase().rpc('record_admin_access', {
    p_used_on: i.usedOn,
    p_service: i.service,
    p_reason: i.reason,
    p_changed: i.changed,
  });
  if (error) throw error;
}

export interface KeyRow {
  service: string;
  label: string;
  howTo: string;
  lastRotated: string | null;
}

export async function loadKeys(): Promise<KeyRow[]> {
  const { data, error } = await getSupabase().rpc('key_rotation_list');
  if (error) throw error;
  return ((data ?? []) as Record<string, unknown>[]).map((r) => ({
    service: String(r.service ?? ''),
    label: String(r.label ?? ''),
    howTo: String(r.how_to ?? ''),
    lastRotated: strOrNull(r.last_rotated),
  }));
}

export async function markKeyRotated(service: string, on: string): Promise<void> {
  const { error } = await getSupabase().rpc('mark_key_rotated', { p_service: service, p_on: on });
  if (error) throw error;
}
