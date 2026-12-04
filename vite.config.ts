import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
// @ts-expect-error plain JS helper shared with the tests
import { stampServiceWorker } from './tools/sw-stamp.mjs';

// Gives dist/sw.js a cache name that changes with every build (T-173).
function stampServiceWorkerPlugin(): Plugin {
  return {
    name: 'stamp-service-worker',
    apply: 'build',
    closeBundle() {
      const file = 'dist/sw.js';
      if (!existsSync(file)) return;
      const id = Date.now().toString(36);
      writeFileSync(file, stampServiceWorker(readFileSync(file, 'utf8'), id));
    },
  };
}

export default defineConfig({
  plugins: [react(), stampServiceWorkerPlugin()],
  test: {
    environment: 'jsdom',
    // Fake public settings so pages that build the client can render in tests and in CI (no .env.local there).
    env: { VITE_SUPABASE_URL: 'http://127.0.0.1:54321', VITE_SUPABASE_ANON_KEY: 'test-anon-key' },
    include: ['src/**/*.test.{ts,tsx}', 'supabase/functions/**/*.test.ts','tools/**/*.test.mjs'] },
});
