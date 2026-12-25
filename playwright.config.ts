import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  workers: 1,
  timeout: 45_000,
  use: { baseURL: 'http://localhost:5176', channel: process.env.PLAYWRIGHT_CHANNEL || undefined },
})
