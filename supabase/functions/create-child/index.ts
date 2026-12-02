// T-022: create-child Edge Function. Runs on Supabase (Deno). Deploying it is a human step.
// The caller id comes from the verified JWT. The service-role key is read from the function's own
// environment and is never sent to the browser.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { createChild, type CreateChildDeps } from '../_shared/createChild.ts';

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
    // leave null: createChild answers 400
  }

  const deps: CreateChildDeps = {
    callerId: who.user?.id ?? null,
    async getParent(id) {
      const { data: profile } = await admin.from('profiles').select('role').eq('id', id).maybeSingle();
      if (!profile) return null;
      const { data: decl } = await admin.from('parent_declarations').select('parent_id').eq('parent_id', id).maybeSingle();
      const { count } = await admin.from('families').select('child_id', { count: 'exact', head: true }).eq('parent_id', id);
      return { isRegisteredParent: profile.role === 'parent' && decl !== null, childCount: count ?? 0 };
    },
    async createAuthUser(email, password) {
      const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
      if (error) return /already|exists|registered/i.test(error.message) ? 'exists' : 'error';
      return { id: data.user.id };
    },
    async deleteAuthUser(id) {
      await admin.auth.admin.deleteUser(id);
    },
    async insertChild(row) {
      const { error } = await admin.rpc('create_child_records', {
        p_child: row.id,
        p_parent: row.parentId,
        p_display_name: row.displayName,
        p_grade: row.grade,
        p_band: row.band,
        p_school: row.school,
      });
      return !error;
    },
  };

  const result = await createChild(deps, body);
  return result.status === 201 ? reply(201, { childId: result.childId }) : reply(result.status, { error: result.error });
});
