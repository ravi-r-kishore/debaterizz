// T-082: logic of the nightly-job Edge Function. Pure, so it can be unit-tested without Deno.
export interface NightlyDeps {
  authorised: boolean;
  run: () => Promise<{ results_checked: number; streaks_saved: number } | null>;
}

export interface NightlyOutcome {
  status: number;
  body: { ok: boolean; error?: string; results_checked?: number; streaks_saved?: number };
}

export async function nightlyJob(deps: NightlyDeps): Promise<NightlyOutcome> {
  if (!deps.authorised) return { status: 401, body: { ok: false, error: 'Not allowed.' } };
  try {
    const out = await deps.run();
    if (!out) return { status: 500, body: { ok: false, error: 'The nightly job did not finish.' } };
    return { status: 200, body: { ok: true, ...out } };
  } catch {
    return { status: 500, body: { ok: false, error: 'The nightly job did not finish.' } };
  }
}
