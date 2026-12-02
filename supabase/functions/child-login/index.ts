// T-023: child-login Edge Function (Deno). Deploying it is a human step (H-7 for the captcha secret).
// TURNSTILE_SECRET_KEY and SUPABASE_SERVICE_ROLE_KEY come only from the function's own secrets.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { childLogin, type ChildLoginDeps } from '../_shared/childLogin.ts';

const cors = {
  'Access-Control-Allow-Origin': Deno.env.get('ALLOWED_ORIGIN') ?? '',
  'Access-Control-Allow-Headers': 'content-type',
};

function reply(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return reply(405, { error: 'Method not allowed.' });

  const url = Deno.env.get('SUPABASE_URL')!;
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const anon = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { auth: { persistSession: false } });

  let body: unknown = null;
  try {
    body = await req.json();
  } catch {
    // leave null: childLogin answers as a failed login
  }

  const deps: ChildLoginDeps = {
    async recentFailures(username) {
      const { data } = await admin.rpc('child_login_recent_failures', { p_username: username });
      return typeof data === 'number' ? data : 0;
    },
    async recordFailure(username) {
      await admin.rpc('child_login_record_failure', { p_username: username });
    },
    async clearFailures(username) {
      await admin.rpc('child_login_clear_failures', { p_username: username });
    },
    async verifyCaptcha(token) {
      const secret = Deno.env.get('TURNSTILE_SECRET_KEY');
      if (!secret) return false; // fail closed until H-7 is done
      const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST',
        body: new URLSearchParams({ secret, response: token }),
      });
      const out = (await res.json()) as { success?: boolean };
      return out.success === true;
    },
    async signIn(email, password) {
      const { data, error } = await anon.auth.signInWithPassword({ email, password });
      return error || !data.session ? null : data.session;
    },
    async isActive(session) {
      const id = (session as { user?: { id?: string } }).user?.id;
      if (!id) return false;
      const { data } = await admin.from('profiles').select('status').eq('id', id).maybeSingle();
      return data?.status === 'active';
    },
    async endSession(session) {
      const token = (session as { access_token?: string }).access_token;
      if (token) await admin.auth.admin.signOut(token);
    },
  };

  const result = await childLogin(deps, body);
  if (result.status === 200) return reply(200, { session: result.session });
  return reply(result.status, { error: result.error, captchaRequired: 'captchaRequired' in result ? true : undefined });
});
