import process from 'node:process';

import { defineConfig } from 'playwright/test';

import browserConfig from '@duofollow/playwright.config';

const cpuRate = process.env.DUOFOLLOW_PERF_CPU_RATE ?? '1';
if (!['1', '4', '6'].includes(cpuRate))
  throw new Error('DUOFOLLOW_PERF_CPU_RATE must be 1, 4 or 6');
const preview = 'npm run preview:performance -- --host 127.0.0.1 --port 4175 --strictPort';

export default defineConfig({
  ...browserConfig,
  workers: 1,
  retries: 0,
  fullyParallel: false,
  timeout: 120_000,
  outputDir: 'test-results/performance',
  reporter: [['line'], ['./e2e/performance/reporter.ts']],
  projects: [
    { name: 'render', testMatch: '**/*.render.pw.ts' },
    { name: 'baseline', testMatch: '**/*.baseline.pw.ts' },
  ],
  use: {
    ...browserConfig.use,
    baseURL: 'http://127.0.0.1:4175',
    trace: 'off',
    video: 'off',
    screenshot: 'off',
    contextOptions: { reducedMotion: 'no-preference' },
  },
  webServer: {
    ...browserConfig.webServer,
    command:
      process.env.DUOFOLLOW_TEST_PREBUILT === '1'
        ? preview
        : `npm run build:performance && ${preview}`,
    url: 'http://127.0.0.1:4175/duofollow/',
    reuseExistingServer: false,
  },
});
