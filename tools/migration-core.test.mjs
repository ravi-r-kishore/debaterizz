import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const dir = 'supabase/migrations';
const file = readdirSync(dir).find((f) => f.endsWith('_core_tables.sql'));
const sql = file ? readFileSync(`${dir}/${file}`, 'utf8') : '';

const tables = [
  'profiles',
  'families',
  'invites',
  'consents',
  'motions',
  'dossiers',
  'resources',
  'blog_posts',
  'settings',
];

describe('T-010 core tables migration', () => {
  it('exists', () => {
    expect(file).toBeTruthy();
  });
  it.each(tables)('creates %s with RLS enabled (default deny)', (t) => {
    expect(sql).toMatch(new RegExp(`create table public\\.${t}\\b`));
    expect(sql).toMatch(new RegExp(`alter table public\\.${t} enable row level security`));
  });
  it('defines role and status enums with the PRD values', () => {
    expect(sql).toMatch(/create type public\.user_role as enum \('student', 'parent', 'mentor', 'council', 'operator'\)/);
    expect(sql).toMatch(/create type public\.profile_status as enum \('pending', 'active', 'suspended'\)/);
  });
  it('safe defaults: photos not approved, new profiles pending', () => {
    expect(sql).toMatch(/photo_approved boolean not null default false/);
    expect(sql).toMatch(/status public\.profile_status not null default 'pending'/);
  });
  it('children have no email column on profiles', () => {
    const block = sql.match(/create table public\.profiles \(([\s\S]*?)\n\);/)?.[1] ?? '';
    expect(block).not.toMatch(/\bemail\b/);
  });
  it('adds no policies yet (T-013 owns them) and no grants to anon', () => {
    expect(sql).not.toMatch(/create policy/);
    expect(sql).not.toMatch(/grant .* to anon/i);
  });
});
