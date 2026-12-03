// T-026d: use-recovery-code Edge Function (Deno). Deploying it is a human step.
// The caller id comes from the verified JWT. The service-role key stays in the function's own
// environment. A recovery code never creates a session or aal2: it only removes the old authenticator.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { useRecoveryCode, type RecoveryCodeDeps } from '../_shared/recoveryCode.ts';

const cors = {
  'Access-Control-Allow-Origin': Deno.env.get('ALLOWED_ORIGIN') ?? '',
  'Access-Control-Allow-Headers': 'authorization, content-type',
};

function reply(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return reply(405, { error: 'Method not allowed.' });

  const admin = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    {
      auth: { persistSession: false },
    },
  );
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer /i, '');
  const { data: who } = token ? await admin.auth.getUser(token) : { data: { user: null } };

  let body: unknown = null;
  try {
    body = await req.json();
  } catch {
    // leave null: useRecoveryCode answers 400
  }

  const deps: RecoveryCodeDeps = {
    callerId: who.user?.id ?? null,
    async consume(profileId, hash) {
      const { data, error } = await admin.rpc('consume_recovery_code', {
        p_profile: profileId,
        p_hash: hash,
      });
      if (error) return 'wrong';
      return data === 'ok' || data === 'locked' ? data : 'wrong';
    },
    async removeFactors(profileId) {
      const { data, error } = await admin.auth.admin.mfa.listFactors({ userId: profileId });
      if (error) return false;
      for (const f of data.factors) {
        const r = await admin.auth.admin.mfa.deleteFactor({ id: f.id, userId: profileId });
        if (r.error) return false;
      }
      return true;
    },
  };

  const result = await useRecoveryCode(deps, body);
  return result.status === 200
    ? reply(200, { ok: true })
    : reply(result.status, { error: result.error });
});
