import { defineConfig, devices } from '@playwright/test'
import base from './playwright.config'

/**
 * README screenshots: restores a NoDrobe backup into a throwaway account on the LOCAL stack and
 * photographs the main screens at iPhone size, light and dark. Nothing touches the hosted project.
 * Run: npx supabase start && BACKUP=path/to/nodrobe-backup.zip npm run screenshots
 */
export default defineConfig({
  ...base,
  testDir: 'tests/screenshots',
  timeout: 15 * 60_000,
  projects: [{ name: 'iphone', use: { ...devices['iPhone 15'], deviceScaleFactor: 2 } }],
})
