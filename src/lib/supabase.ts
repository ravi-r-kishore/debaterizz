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
