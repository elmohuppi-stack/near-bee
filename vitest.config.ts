import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    // Playwright-Specs laufen über `pnpm test:e2e`, nicht über Vitest.
    include: ['tests/**/*.test.ts'],
  },
})
