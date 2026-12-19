import { defineConfig, devices } from '@playwright/test';

/**
 * E2E: `npm run e2e` starts its own servers – a throwaway backend on :8011 (copy of the local DB)
 * and the website on :4310 – so tests never touch real data. Set E2E_URL to test another site.
 */
const own = !process.env['E2E_URL'];
export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  retries: 0,
  workers: 1,
  reporter: [['list']],
  use: { baseURL: process.env['E2E_URL'] ?? 'http://127.0.0.1:4310', trace: 'retain-on-failure' },
  webServer: own
    ? [
        {
          command: 'node e2e/serve-api.mjs',
          url: 'http://127.0.0.1:8011/api/health',
          timeout: 60_000,
          reuseExistingServer: false,
        },
        {
          command: 'npx ng serve --port 4310 --proxy-config proxy.e2e.json',
          url: 'http://127.0.0.1:4310',
          timeout: 240_000,
          reuseExistingServer: false,
        },
      ]
    : undefined,
  projects: [
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
    {
      name: 'tablet',
      use: { ...devices['Desktop Chrome'], viewport: { width: 820, height: 1180 }, hasTouch: true },
    },
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
  ],
});
