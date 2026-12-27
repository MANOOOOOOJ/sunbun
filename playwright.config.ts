import { defineConfig, devices } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const useLiveApi = process.env.E2E_USE_LIVE_API === '1';
const webPort = Number(process.env.E2E_WEB_PORT || (useLiveApi ? 3100 : 3110));
const apiPort = Number(process.env.E2E_API_PORT || (useLiveApi ? 4100 : 4110));
const appOrigin = `http://localhost:${webPort}`;
const apiBase = `http://localhost:${apiPort}/api/v1`;

const hasNextBuild = fs.existsSync(path.join(__dirname, 'apps', 'web', '.next', 'BUILD_ID'));

const playwrightCacheExists = fs.existsSync(path.join(os.homedir(), 'AppData', 'Local', 'ms-playwright'))
  || fs.existsSync(path.join(os.homedir(), '.cache', 'ms-playwright'));

export default defineConfig({
  testDir: './e2e',
  expect: {
    timeout: 15_000,
  },
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: appOrigin,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        // Reuse installed Chrome cleanly on local Windows when ms-playwright cache isn't downloaded
        ...(process.env.CI || playwrightCacheExists ? {} : { channel: 'chrome' }),
      },
    },
  ],
  webServer: [
    ...(useLiveApi
      ? []
      : [
          {
            command: 'node e2e/mock-api-server.mjs',
            url: `http://127.0.0.1:${apiPort}/api/v1/health`,
            reuseExistingServer: false,
            timeout: 30_000,
            env: {
              MOCK_API_PORT: String(apiPort),
              E2E_APP_ORIGIN: appOrigin,
            },
          },
        ]),
    {
      command: (() => {
        const subCmd = hasNextBuild ? `next start -p ${webPort}` : `next dev -p ${webPort}`;
        return process.platform === 'win32'
          ? `npm.cmd exec --workspace=@sunbun/web -- ${subCmd}`
          : `npm exec --workspace=@sunbun/web -- ${subCmd}`;
      })(),
      url: appOrigin,
      reuseExistingServer: useLiveApi && !process.env.CI,
      timeout: 120_000,
      env: {
        NEXT_PUBLIC_APP_URL: appOrigin,
        NEXT_PUBLIC_API_BASE_URL: apiBase,
        API_INTERNAL_URL: `http://127.0.0.1:${apiPort}`,
        NEXT_PUBLIC_ADMIN_ROUTE_PREFIX: '/studio-nisha-ops',
      },
    },
  ],
});
