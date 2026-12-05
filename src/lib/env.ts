// Checks the browser's VITE_ settings at start-up with zod, so a missing URL or key fails loudly instead
// of half-working. Only public values may appear here: never a server-only key or any other secret.
import { z } from 'zod';

const schema = z.object({
  VITE_SUPABASE_URL: z.url(),
  VITE_SUPABASE_ANON_KEY: z.string().min(1),
  VITE_TURNSTILE_SITE_KEY: z.string().optional(),
});

export type AppEnv = z.infer<typeof schema>;

/** Validates browser-visible settings. Only public (VITE_) values belong here. */
export function parseEnv(raw: Record<string, unknown>): AppEnv {
  const result = schema.safeParse(raw);
  if (!result.success) {
    const names = result.error.issues.map((i) => i.path.join('.')).join(', ');
    throw new Error(`Missing or invalid settings: ${names}. See .env.example.`);
  }
  return result.data;
}
