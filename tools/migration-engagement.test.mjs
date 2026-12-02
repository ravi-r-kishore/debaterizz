import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const dir = 'supabase/migrations';
const file = readdirSync(dir).find((f) => f.endsWith('_engagement_tables.sql'));
const sql = file ? readFileSync(`${dir}/${file}`, 'utf8') : '';

const tables = [
  'xp_events',
  'badges',
  'user_badges',
  'topic_votes',
  'reports',
  'audit_log',
  'metrics_daily',
  'contact_messages',
];

describe('T-012 engagement, reports, audit, metrics migration', () => {
  it('exists', () => {
    expect(file).toBeTruthy();
  });
  it.each(tables)('creates %s with RLS enabled (default deny)', (t) => {
    expect(sql).toMatch(new RegExp(`create table public\\.${t}\\b`));
    expect(sql).toMatch(new RegExp(`alter table public\\.${t} enable row level security`));
  });
  it('metrics_daily is aggregate only: no user column', () => {
    const block = sql.match(/create table public\.metrics_daily \(([\s\S]*?)\n\);/)?.[1] ?? '';
    expect(block).toMatch(/\bmetric\b/);
    expect(block).not.toMatch(/user_id|child_id/);
  });
  it('audit_log has actor, action, target and time', () => {
    const block = sql.match(/create table public\.audit_log \(([\s\S]*?)\n\);/)?.[1] ?? '';
    for (const c of ['actor', 'action', 'target', 'at']) expect(block).toMatch(new RegExp(`\\b${c}\\b`));
  });
  it('one topic vote per user per motion', () => {
    expect(sql).toMatch(/primary key \(motion_id, user_id\)/);
  });
  it('has no policies', () => {
    expect(sql).not.toMatch(/create policy/);
  });
});
