import { defineConfig, devices } from '@playwright/test'

/**
 * The production build with its service worker, served by `vite preview`
 * against the LOCAL Supabase stack: checks that the installed app opens and
 * shows saved data with no connection at all (a full reload offline).
 * Run: npx supabase start && npm run test:pwa
 */
export default defineConfig({
  testDir: 'tests/pwa',
  globalSetup: './tests/db/globalSetup.ts',
  timeout: 90_000,
  expect: { timeout: 10_000 },
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:4174',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    serviceWorkers: 'allow',
  },
  projects: [{ name: 'iphone-webkit', use: { ...devices['iPhone 15'] } }],
  webServer: {
    command: 'npx vite build --mode localdb && npx vite preview --mode localdb --port 4174 --strictPort',
    url: 'http://localhost:4174',
    reuseExistingServer: false,
    timeout: 180_000,
  },
})
