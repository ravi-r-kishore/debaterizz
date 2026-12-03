import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    // Fake public settings so pages that build the client can render in tests and in CI (no .env.local there).
    env: { VITE_SUPABASE_URL: 'http://127.0.0.1:54321', VITE_SUPABASE_ANON_KEY: 'test-anon-key' },
    include: ['src/**/*.test.{ts,tsx}', 'supabase/functions/**/*.test.ts','tools/**/*.test.mjs'] },
});
