import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (f) => readFileSync(`.github/workflows/${f}`, 'utf8');

describe('workflows', () => {
  it('ci runs npm run check on every push and pull request, with no secrets', () => {
    const y = read('ci.yml');
    expect(y).toMatch(/^name: ci$/m);
    expect(y).toMatch(/on:\s*\n\s*push:\s*\n\s*pull_request:/);
    expect(y).toContain('npm run check');
    expect(y).not.toContain('secrets');
    expect(y).not.toContain('pages deploy');
  });
  it('deploy is optional, runs only on pushes to main and never runs the check', () => {
    const y = read('deploy.yml');
    expect(y).toMatch(/push:\s*\n\s*branches: \[main\]/);
    expect(y).not.toContain('pull_request');
    expect(y).toContain('pages deploy');
    expect(y).toContain("CLOUDFLARE_API_TOKEN != ''");
    expect(y).toContain('continue-on-error: true');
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
    for (const f of ['ci.yml', 'deploy.yml']) {
      const y = read(f);
      expect(y).toContain('contents: read');
      expect(y).not.toMatch(/token:\s*[A-Za-z0-9_-]{20,}/i);
    }
  });
});
