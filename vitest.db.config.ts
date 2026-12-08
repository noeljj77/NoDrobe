import { defineConfig } from 'vitest/config'

/** Integration tests against the local Supabase stack (`npx supabase start`). */
export default defineConfig({
  test: {
    include: ['tests/db/**/*.test.ts'],
    environment: 'node',
    globalSetup: ['tests/db/globalSetup.ts'],
    testTimeout: 20_000,
    hookTimeout: 30_000,
    fileParallelism: false,
  },
})
