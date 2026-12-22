import { defineConfig, devices } from '@playwright/test'

// Im Container liegt ein vorinstalliertes Chromium. Auf anderen Rechnern wird der Standard genutzt.
const vorhandenerBrowser = '/opt/pw-browsers/chromium'

export default defineConfig({
  testDir: 'e2e',
  timeout: 90_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'off',
    launchOptions: { executablePath: process.env.CI ? undefined : vorhandenerBrowser },
  },
  webServer: {
    command: 'npm run dev -- --port 5173 --strictPort',
    url: 'http://localhost:5173',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 } } },
    { name: 'handy', use: { ...devices['Pixel 7'] } },
  ],
})
