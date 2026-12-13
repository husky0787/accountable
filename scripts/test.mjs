import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const localBin = path.join(os.homedir(), '.local', 'bin');
const pathSep = process.platform === 'win32' ? ';' : ':';
const currentPath = process.env.PATH || '';
const envPath =
  fs.existsSync(localBin) && !currentPath.includes(localBin)
    ? `${localBin}${pathSep}${currentPath}`
    : currentPath;

const tempDbPath = path.join(os.tmpdir(), `accountable-test-${Date.now()}-${process.pid}.db`);

const { DATABASE_URL: _ignoredDatabaseUrl, ...cleanEnv } = process.env;
const sharedEnv = {
  ...cleanEnv,
  PATH: envPath,
  ACCOUNTABLE_DB_PATH: tempDbPath,
};

function runStep(label, commandLine) {
  console.log(`\n=== ${label} ===`);
  const result = spawnSync(commandLine, {
    stdio: 'inherit',
    shell: true,
    env: sharedEnv,
  });
  if (result.status !== 0) {
    throw new Error(`${label} failed with exit code ${result.status ?? 1}`);
  }
}

try {
  runStep('Backend unit tests (pytest)', 'uv run pytest');
  runStep('Frontend unit tests (vitest)', 'npm --workspace frontend run test');
  runStep('End-to-end tests (playwright)', 'npx playwright test');
  console.log('\nAll test suites passed.');
} catch (error) {
  console.error(`\nTest run failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  for (const suffix of ['', '-wal', '-shm', '-journal']) {
    const file = `${tempDbPath}${suffix}`;
    if (fs.existsSync(file)) {
      try {
        fs.unlinkSync(file);
      } catch {
        // ignore cleanup lock errors on Windows
      }
    }
  }
}
