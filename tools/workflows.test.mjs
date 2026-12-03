import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (f) => readFileSync(`.github/workflows/${f}`, 'utf8');

describe('workflows', () => {
  it('check runs npm run check on pull requests', () => {
    const y = read('check.yml');
    expect(y).toMatch(/on:\s*\n\s*pull_request:/);
    expect(y).toContain('npm run check');
    expect(y).not.toContain('secrets.');
  });
  it('deploy runs only on pushes to main, after the check', () => {
    const y = read('deploy.yml');
    expect(y).toMatch(/push:\s*\n\s*branches: \[main\]/);
    expect(y).not.toContain('pull_request');
    expect(y.indexOf('npm run check')).toBeLessThan(y.indexOf('pages deploy'));
  });
  it('schedule posts to both functions with the secret header and never prints it', () => {
    const y = read('schedule.yml');
    expect(y).toMatch(/cron: '[^']+'/);
    expect(y).toContain('workflow_dispatch');
    expect(y).toContain('contents: read');
    expect(y).toContain('secrets.SCHEDULER_SECRET');
    expect(y).toContain('secrets.SUPABASE_FUNCTIONS_URL');
    expect(y).toContain('x-scheduler-secret: $SCHEDULER_SECRET');
    expect(y).toContain('/nightly-job');
    expect(y).toContain('/send-weekly-invite');
    expect(y).not.toMatch(/echo[^\n]*SCHEDULER_SECRET/);
    expect(y).not.toMatch(/set -x|--verbose|\s-v\s/);
    // secrets are used only through env, never inline in a command
    expect(y.match(/\$\{\{\s*secrets\./g)?.length).toBe(2);
  });
  it('deploy runbook documents the schedule secrets', () => {
    const d = readFileSync('docs/runbooks/deploy.md', 'utf8');
    expect(d).toContain('schedule.yml');
    expect(d).toContain('SUPABASE_FUNCTIONS_URL');
  });
  it('uses read-only permissions and no hard-coded tokens', () => {
    for (const f of ['check.yml', 'deploy.yml']) {
      const y = read(f);
      expect(y).toContain('contents: read');
      expect(y).not.toMatch(/token:\s*[A-Za-z0-9_-]{20,}/i);
    }
  });
});
