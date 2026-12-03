// T-082: nightly-job Edge Function (Deno). Deploying it and scheduling it (once a day) is a human step (H-5).
// Called by a scheduler with the header x-scheduler-secret. Safe to call more than once a day.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { nightlyJob } from '../_shared/nightlyJob.ts';

function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response(JSON.stringify({ error: 'Method not allowed.' }), { status: 405 });
  const secret = Deno.env.get('SCHEDULER_SECRET') ?? '';
  const given = req.headers.get('x-scheduler-secret') ?? '';
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });
  const out = await nightlyJob({
    authorised: secret.length >= 16 && sameText(secret, given),
    async run() {
      const { data, error } = await admin.rpc('nightly_run');
      if (error || !data) return null;
      // T-092: chat older than 90 days, inactive-account warnings and deletions (numbers come from settings)
      const { error: retentionError } = await admin.rpc('retention_run');
      if (retentionError) return null;
      // T-093b: end timed locks, delete removed accounts once the 30 days are over
      const { error: staffError } = await admin.rpc('staff_maintenance');
      if (staffError) return null;
      // T-093e: delete takedown copies once their 90 days are over
      const { error: takedownError } = await admin.rpc('takedown_purge');
      if (takedownError) return null;
      // T-093f: lock children whose parent has not reviewed a material consent change within the grace period
      const { error: reconsentError } = await admin.rpc('reconsent_enforce');
      if (reconsentError) return null;
      // T-100: fill metrics_daily (totals only; counts under 5 are never stored)
      const { error: metricsError } = await admin.rpc('metrics_run');
      if (metricsError) return null;
      // T-090: remove photo files of deleted children (SQL cannot delete from Storage)
      const { data: queued } = await admin.rpc('pending_storage_cleanup');
      const done: number[] = [];
      for (const q of (queued ?? []) as { id: number; bucket: string; path: string }[]) {
        const { error: rmError } = await admin.storage.from(q.bucket).remove([q.path]);
        if (!rmError) done.push(q.id);
      }
      if (done.length > 0) await admin.rpc('done_storage_cleanup', { p_ids: done });
      return data as { results_checked: number; streaks_saved: number };
    },
  });
  return new Response(JSON.stringify(out.body), { status: out.status, headers: { 'content-type': 'application/json' } });
});
