// The single Supabase client the browser uses. Every feature's data file calls getSupabase(), so there
// is one login session and one realtime connection. Row-level security in the database decides access.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { parseEnv } from './env';

let client: SupabaseClient | undefined;

/** The one browser Supabase client. Uses the public anon key only; row-level security does the rest. */
export function getSupabase(): SupabaseClient {
  if (!client) {
    const env = parseEnv(import.meta.env);
    client = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY);
  }
  return client;
}
