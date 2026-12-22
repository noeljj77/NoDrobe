import { defineConfig, devices } from '@playwright/test'

/**
 * End-to-end tests run against the LOCAL Supabase stack (Docker) and the
 * `dev:localdb` Vite server. They create a throwaway user and delete it after.
 * Run: npx supabase start && npm run test:e2e
 */
export default defineConfig({
  testDir: 'tests/e2e',
  globalSetup: './tests/db/globalSetup.ts',
  timeout: 120_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:5174',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    // WebKit is the engine behind iPhone Safari, the app's primary target.
    { name: 'iphone-webkit', use: { ...devices['iPhone 15'] } },
  ],
  webServer: {
    command: 'npm run dev:localdb',
    url: 'http://localhost:5174',
    reuseExistingServer: true,
    timeout: 60_000,
    // Background removal uses a stand-in instead of downloading the 44 MB model.
    env: { VITE_CUTOUT: 'stub' },
  },
})
