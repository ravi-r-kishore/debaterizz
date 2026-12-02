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
  it('uses read-only permissions and no hard-coded tokens', () => {
    for (const f of ['check.yml', 'deploy.yml']) {
      const y = read(f);
      expect(y).toContain('contents: read');
      expect(y).not.toMatch(/token:\s*[A-Za-z0-9_-]{20,}/i);
    }
  });
});
