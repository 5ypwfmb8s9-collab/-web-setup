import { existsSync } from 'node:fs'
import { defineConfig, devices } from '@playwright/test'

// Im Container liegt ein vorinstalliertes Chromium. Auf anderen Rechnern wird der Standard genutzt.
const vorhandenerBrowser = '/opt/pw-browsers/chromium'

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  fullyParallel: true,
  // Jede Partie lässt zwei Engines rechnen. Mehr als drei Tests zugleich würden sich gegenseitig bremsen.
  workers: process.env.CI ? 2 : 3,
  forbidOnly: Boolean(process.env.CI),
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'off',
    launchOptions: { executablePath: existsSync(vorhandenerBrowser) ? vorhandenerBrowser : undefined },
  },
  webServer: {
    command: 'npm run dev -- --port 5173 --strictPort',
    url: 'http://localhost:5173',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
  projects: [
    { name: 'desktop', testIgnore: /fertig/, use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 } } },
    { name: 'handy', testIgnore: /fertig/, use: { ...devices['Pixel 7'] } },
    // Der fertige Build: Nur er hat Service Worker und Sicherheitsregeln.
    { name: 'bau', testMatch: /bau\.setup\.ts/ },
    { name: 'fertig', testMatch: /fertig/, dependencies: ['bau'], use: { ...devices['Pixel 7'] } },
  ],
})
