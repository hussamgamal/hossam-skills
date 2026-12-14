import { defineConfig, devices } from '@playwright/test';

// E2E for key journeys only. Base URL and seed come from the e2e environment (see environment.md).
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0, // a flaky test is a bug to fix, not to retry
  workers: process.env.CI ? 2 : undefined,
  reporter: [['line'], ['html', { open: 'never', outputFolder: 'e2e/.report' }]],
  outputDir: 'e2e/.results',
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:3000',
    locale: 'ar',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
    actionTimeout: 10_000,
  },
  projects: [
    { name: 'setup', testMatch: /auth\.setup\.ts/ },
    { name: 'desktop', use: { ...devices['Desktop Chrome'] }, dependencies: ['setup'] },
    { name: 'mobile', use: { ...devices['Pixel 7'] }, dependencies: ['setup'], grep: /@mobile/ },
  ],
  // Start the app yourself, or let Playwright do it:
  // webServer: [
  //   { command: 'php artisan serve --env=e2e --port=8000', url: 'http://127.0.0.1:8000/up', reuseExistingServer: true },
  //   { command: 'pnpm dev --port 3000', url: 'http://localhost:3000', reuseExistingServer: true },
  // ],
});
