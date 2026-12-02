// T-025: reset-child-password Edge Function (Deno). Deploying it is a human step.
// The caller id comes from the verified JWT. The service-role key is read from the function's own
// environment and is never sent to the browser. The new password is never logged.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { resetChildPassword, type ResetChildPasswordDeps } from '../_shared/resetChildPassword.ts';

const cors = {
  'Access-Control-Allow-Origin': Deno.env.get('ALLOWED_ORIGIN') ?? '',
  'Access-Control-Allow-Headers': 'authorization, content-type',
};

function reply(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return reply(405, { error: 'Method not allowed.' });

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer /i, '');
  const { data: who } = token ? await admin.auth.getUser(token) : { data: { user: null } };

  let body: unknown = null;
  try {
    body = await req.json();
  } catch {
    // leave null: resetChildPassword answers 400
  }

  const deps: ResetChildPasswordDeps = {
    callerId: who.user?.id ?? null,
    async isParentOfChild(parentId, childId) {
      const { data } = await admin.rpc('parent_owns_child', { p_parent: parentId, p_child: childId });
      return data === true;
    },
    async setPassword(childId, password) {
      const { error } = await admin.auth.admin.updateUserById(childId, { password });
      return !error;
    },
    async endSessions(childId) {
      await admin.rpc('end_child_sessions', { p_child: childId });
    },
    async recordAudit(parentId, action, target) {
      await admin.rpc('record_parent_action', { p_parent: parentId, p_action: action, p_target: target });
    },
  };

  const result = await resetChildPassword(deps, body);
  return result.status === 200 ? reply(200, { ok: true }) : reply(result.status, { error: result.error });
});
