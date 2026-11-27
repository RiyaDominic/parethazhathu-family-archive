import {defineConfig} from '@playwright/test';

const baseURL = 'http://127.0.0.1:5173';
export default defineConfig({
  testDir: './e2e',
  timeout: 45000,
  expect: {timeout: 10000},
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', {open: 'never'}]],
  use: {
    browserName: 'chromium', baseURL, locale: 'en', reducedMotion: 'reduce',
    trace: 'retain-on-failure',
    launchOptions: process.env.CHROMIUM_PATH ? {executablePath: process.env.CHROMIUM_PATH} : {},
  },
  projects: [
    {name: 'mobile', use: {viewport: {width: 360, height: 800}, hasTouch: true}},
    {name: 'tablet', use: {viewport: {width: 768, height: 1024}, hasTouch: true}},
    {name: 'desktop', use: {viewport: {width: 1280, height: 900}}},
  ],
  webServer: {
    command: (process.env.CI ? 'npm run preview' : 'npm run dev')+' -- --host 127.0.0.1 --port 5173 --strictPort',
    url: baseURL, reuseExistingServer: !process.env.CI,
  },
});
