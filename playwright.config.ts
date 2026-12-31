import { defineConfig, devices } from '@playwright/test';
import { existsSync } from 'node:fs';

const port = 4321;
const baseURL = `http://127.0.0.1:${port}`;
const skipServer = process.env.E2E_NO_WEB_SERVER === '1';
const staticOnly = process.env.E2E_STATIC === '1';

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: staticOnly ? '**/static.spec.ts' : '**/*.spec.ts',
  testIgnore: staticOnly ? [] : ['**/static.spec.ts'],
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 75_000,
  expect: { timeout: 12_000 },
  reporter: [['list']],
  use: {
    baseURL,
    locale: 'ja-JP',
    timezoneId: 'Asia/Tokyo',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    navigationTimeout: 30_000,
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 } },
    },
  ],
  webServer: skipServer
    ? undefined
    : {
        command:
          "node --import tsx server/scripts/seed.ts --db var/e2e.db --visits 775 && PUBLIC_SITE_URL=http://127.0.0.1:4321 PUBLIC_CHEERS_ENABLED=" +
          (staticOnly ? 'false' : 'true') +
          (staticOnly ? ' API_ENABLED=false' : '') +
          ' DB_PATH=var/e2e.db PORT=4321 HOST=127.0.0.1 RATE_LIMIT_MAX=1000 node --import tsx server/index.ts',
        url: `${baseURL}/`,
        reuseExistingServer: false,
        timeout: 120_000,
        stdout: 'ignore',
        stderr: 'pipe',
      },
});

// A previous build left in dist/ is reused by the e2e server; `test:e2e` rebuilds it.
if (!skipServer && !existsSync('dist/index.html')) {
  throw new Error('dist/index.html is missing. Run "npm run test:e2e" (which builds first) or "npm run build".');
}
