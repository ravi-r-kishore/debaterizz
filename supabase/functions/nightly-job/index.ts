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
      return data as { results_checked: number; streaks_saved: number };
    },
  });
  return new Response(JSON.stringify(out.body), { status: out.status, headers: { 'content-type': 'application/json' } });
});
