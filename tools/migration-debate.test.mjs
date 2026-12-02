import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const dir = 'supabase/migrations';
const file = readdirSync(dir).find((f) => f.endsWith('_debate_tables.sql'));
const sql = file ? readFileSync(`${dir}/${file}`, 'utf8') : '';

const tables = [
  'debates',
  'debate_roles',
  'signups',
  'polls',
  'ratings',
  'scores',
  'results',
  'chat_messages',
  'links',
  'poi_queue',
];

describe('T-011 debate tables migration', () => {
  it('exists', () => {
    expect(file).toBeTruthy();
  });
  it.each(tables)('creates %s with RLS enabled (default deny)', (t) => {
    expect(sql).toMatch(new RegExp(`create table public\\.${t}\\b`));
    expect(sql).toMatch(new RegExp(`alter table public\\.${t} enable row level security`));
  });
  it('debates carry timer state columns', () => {
    const block = sql.match(/create table public\.debates \(([\s\S]*?)\n\);/)?.[1] ?? '';
    for (const c of ['timer_state', 'timer_started_at', 'timer_elapsed_ms', 'timer_speaker_position', 'meet_link', 'chair_id'])
      expect(block).toMatch(new RegExp(`\\b${c}\\b`));
  });
  it('chat and links default to unapproved/blocked-safe values', () => {
    expect(sql).toMatch(/blocked boolean not null default false/);
  });
  it('one vote per user per phase and one score per judge per speaker', () => {
    expect(sql).toMatch(/primary key \(debate_id, phase, user_id\)/);
    expect(sql).toMatch(/primary key \(debate_id, judge_id, speaker_id\)/);
  });
  it('has no policies and no private-message table', () => {
    expect(sql).not.toMatch(/create policy/);
    expect(sql).not.toMatch(/create table public\.(messages|dm|direct)/);
  });
});
