import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests run against the real stack: PostgreSQL and Mailpit must already be
 * running (`docker compose up -d` or `pnpm services:local`) and migrated. The API and
 * the Vite client are started here unless they are already running.
 */
const CLIENT_URL = process.env.E2E_BASE_URL ?? 'http://localhost:5173';
const API_HEALTH_URL = process.env.E2E_API_HEALTH_URL ?? 'http://127.0.0.1:3001/health';

export default defineConfig({
  testDir: './e2e',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: CLIENT_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        // Software WebGL so the 3D canvas renders on machines and CI runners without a GPU.
        launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
      },
    },
  ],
  webServer: [
    {
      command: 'pnpm --filter @kosgames/server dev',
      url: API_HEALTH_URL,
      reuseExistingServer: true,
      timeout: 60_000,
    },
    {
      command: 'pnpm --filter @kosgames/client dev',
      url: CLIENT_URL,
      reuseExistingServer: true,
      timeout: 60_000,
    },
  ],
});
