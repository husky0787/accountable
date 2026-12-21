import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { defineConfig } from '@playwright/test';

const apiPort = process.env.ACCOUNTABLE_API_PORT || '8011';
const webPort = process.env.ACCOUNTABLE_WEB_PORT || '5179';
const testDbPath =
  process.env.ACCOUNTABLE_DB_PATH ||
  path.join(os.tmpdir(), `accountable-e2e-${process.pid}.db`);
const authStatePath =
  process.env.ACCOUNTABLE_E2E_AUTH_STATE ||
  path.join(os.tmpdir(), 'accountable-e2e-auth-state.json');

function detectBrowserChannel(): 'chrome' | 'msedge' | undefined {
  if (process.env.PLAYWRIGHT_CHANNEL) {
    return process.env.PLAYWRIGHT_CHANNEL as 'chrome' | 'msedge';
  }
  if (process.platform === 'win32') {
    const chromeCandidates = [
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
      path.join(process.env.LOCALAPPDATA || '', 'Google\\Chrome\\Application\\chrome.exe'),
    ];
    if (chromeCandidates.some((p) => p && fs.existsSync(p))) {
      return 'chrome';
    }
    const edgeCandidates = [
      'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
      'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    ];
    if (edgeCandidates.some((p) => fs.existsSync(p))) {
      return 'msedge';
    }
    return undefined;
  }
  if (process.platform === 'darwin') {
    if (fs.existsSync('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')) {
      return 'chrome';
    }
    if (fs.existsSync('/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge')) {
      return 'msedge';
    }
    return undefined;
  }
  const linuxChrome = ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable'];
  if (linuxChrome.some((p) => fs.existsSync(p))) {
    return 'chrome';
  }
  const linuxEdge = ['/usr/bin/microsoft-edge', '/usr/bin/microsoft-edge-stable'];
  if (linuxEdge.some((p) => fs.existsSync(p))) {
    return 'msedge';
  }
  return undefined;
}

const channel = detectBrowserChannel();

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 45_000,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: `http://127.0.0.1:${webPort}`,
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
    ...(channel ? { channel } : {}),
  },
  projects: [
    {
      name: 'setup',
      testMatch: /auth\.setup\.ts/,
    },
    {
      name: 'unauthenticated',
      testMatch: /auth\.spec\.ts/,
      use: {
        storageState: { cookies: [], origins: [] },
      },
    },
    {
      name: 'authenticated',
      testIgnore: [/auth\.setup\.ts/, /auth\.spec\.ts/],
      dependencies: ['setup'],
      use: {
        storageState: authStatePath,
      },
    },
  ],
  webServer: [
    {
      command: `uv run uvicorn backend.main:app --host 127.0.0.1 --port ${apiPort}`,
      url: `http://127.0.0.1:${apiPort}/api/health`,
      reuseExistingServer: false,
      timeout: 30_000,
      env: {
        ...process.env,
        DATABASE_URL: '',
        SUPABASE_URL: '',
        SUPABASE_PUBLISHABLE_KEY: '',
        ACCOUNTABLE_DB_PATH: testDbPath,
        ACCOUNTABLE_TEST_AUTH: '1',
        ACCOUNTABLE_IGNORE_DOTENV: '1',
      },
    },
    {
      command: 'npm --workspace frontend run dev',
      url: `http://127.0.0.1:${webPort}`,
      reuseExistingServer: false,
      timeout: 30_000,
      env: {
        ...process.env,
        ACCOUNTABLE_API_PORT: apiPort,
        ACCOUNTABLE_WEB_PORT: webPort,
      },
    },
  ],
});
