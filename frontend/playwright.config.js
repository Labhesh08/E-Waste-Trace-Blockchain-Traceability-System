import { defineConfig, devices } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const chromeCandidates = [
  process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
  process.env.PROGRAMFILES && path.join(process.env.PROGRAMFILES, 'Google', 'Chrome', 'Application', 'chrome.exe'),
  process.env['PROGRAMFILES(X86)'] && path.join(process.env['PROGRAMFILES(X86)'], 'Google', 'Chrome', 'Application', 'chrome.exe'),
].filter(Boolean);
const installedChrome = chromeCandidates.find((candidate) => fs.existsSync(candidate));
const launchOptions = installedChrome ? { executablePath: installedChrome } : undefined;
const npmCommand = process.platform === 'win32' ? 'npm.cmd' : 'npm';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  retries: 0,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:5188',
    browserName: 'chromium',
    headless: true,
    launchOptions,
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `${npmCommand} run dev -- --host 127.0.0.1 --port 5188`,
    url: 'http://127.0.0.1:5188',
    reuseExistingServer: true,
    timeout: 30_000,
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], launchOptions } }],
  outputDir: './test-results',
});
