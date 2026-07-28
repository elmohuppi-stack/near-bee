import { defineConfig, devices } from '@playwright/test'

/**
 * Browser-Smoke-Test (docs/PLAN.md 10 · Tests).
 *
 * Nötig, weil curl eine ganze Fehlerklasse nicht sieht: ein fehlgeschlagener
 * Client-Import lässt das Server-Rendering unberührt und stürzt erst bei der
 * Hydration ab. Genau das ist mit dem Default-Import von MapLibre passiert.
 */
export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  reporter: [['list']],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:3000',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
})
