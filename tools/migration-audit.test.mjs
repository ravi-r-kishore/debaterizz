import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const dir = 'supabase/migrations';
const file = readdirSync(dir).find((f) => f.endsWith('_audit_trigger.sql'));
const sql = file ? readFileSync(`${dir}/${file}`, 'utf8') : '';

const moderated = [
  'profiles', 'families', 'motions', 'dossiers', 'resources', 'blog_posts',
  'settings', 'debates', 'results', 'chat_messages', 'links', 'reports', 'consents',
];

describe('T-015 audit trigger migration', () => {
  it('exists', () => {
    expect(file).toBeTruthy();
  });
  it('audit function is security definer with a fixed search_path', () => {
    expect(sql).toMatch(/function public\.audit_row_change\(\)[\s\S]*security definer[\s\S]*set search_path = ''/);
  });
  it('only logs council and operator actors', () => {
    expect(sql).toMatch(/role in \('council', 'operator'\)/);
  });
  it.each(moderated)('%s has an after insert/update/delete audit trigger', (t) => {
    expect(sql).toMatch(
      new RegExp(`create trigger audit_${t}\\s+after insert or update or delete on public\\.${t}`),
    );
  });
  it('logs table and id only, never row contents', () => {
    expect(sql).not.toMatch(/to_jsonb\(new\)\s*(,|\))/);
    expect(sql).toMatch(/tg_table_name/);
  });
  it('audit_log is append-only: update, delete and truncate are blocked', () => {
    expect(sql).toMatch(/revoke update, delete, truncate on public\.audit_log from public, anon, authenticated/);
    expect(sql).toMatch(/before update or delete on public\.audit_log/);
    expect(sql).toMatch(/before truncate on public\.audit_log/);
    expect(sql).toMatch(/raise exception/);
  });
  it('adds no client write policy to audit_log', () => {
    expect(sql).not.toMatch(/create policy[\s\S]{0,80}audit_log/);
  });
});
