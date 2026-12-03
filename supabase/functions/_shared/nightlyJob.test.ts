import { describe, expect, it, vi } from 'vitest';
import { nightlyJob } from './nightlyJob';

describe('nightlyJob', () => {
  it('refuses without the scheduler secret and does not run', async () => {
    const run = vi.fn();
    const out = await nightlyJob({ authorised: false, run });
    expect(out.status).toBe(401);
    expect(run).not.toHaveBeenCalled();
  });

  it('returns the counts when it runs', async () => {
    const out = await nightlyJob({ authorised: true, run: async () => ({ results_checked: 2, streaks_saved: 5 }) });
    expect(out).toEqual({ status: 200, body: { ok: true, results_checked: 2, streaks_saved: 5 } });
  });

  it('hides errors from the caller', async () => {
    const failed = await nightlyJob({
      authorised: true,
      run: async () => {
        throw new Error('secret detail');
      },
    });
    expect(failed.status).toBe(500);
    expect(JSON.stringify(failed.body)).not.toContain('secret');
    expect((await nightlyJob({ authorised: true, run: async () => null })).status).toBe(500);
  });
});
