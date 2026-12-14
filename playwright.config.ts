import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  testMatch: /e2e\.spec\.ts/,
  timeout: 45_000,
  expect: { timeout: 6000 },
  use: {
    baseURL: 'http://127.0.0.1:45589',
    headless: true,
  },
  webServer: {
    command: 'DOMINO_TEST_RUN=1 PORT=45589 npm run preview',
    url: 'http://127.0.0.1:45589',
    reuseExistingServer: false,
    timeout: 25_000,
  },
});
