import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  workers: 2,
  retries: 0,
  forbidOnly: !!process.env.CI,
  timeout: 45_000,
  expect: { timeout: 7_000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    actionTimeout: 8_000,
    navigationTimeout: 12_000,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    serviceWorkers: 'block',
    locale: 'fr-FR'
  },
  projects: [
    { name: 'chromium', testIgnore: '**/mobile.spec.js', use: { browserName: 'chromium' } },
    { name: 'firefox', testIgnore: '**/mobile.spec.js', use: { browserName: 'firefox' } },
    { name: 'webkit', testIgnore: '**/mobile.spec.js', use: { browserName: 'webkit' } },
    { name: 'mobile', use: {
      browserName: 'chromium', viewport: { width: 390, height: 844 },
      isMobile: true, hasTouch: true
    } }
  ]
});
