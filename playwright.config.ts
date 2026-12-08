import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/acceptance/browser',
  use: {
    baseURL: process.env.TEAMSEED_ACCEPTANCE_ORIGIN ?? 'http://127.0.0.1:4321',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
});
