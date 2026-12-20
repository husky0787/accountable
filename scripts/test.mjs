import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildSharedEnv, runStep } from './runner.mjs';

const unitOnly = process.argv.includes('--unit-only');
const tempDbPath = path.join(os.tmpdir(), `accountable-test-${Date.now()}-${process.pid}.db`);

const sharedEnv = buildSharedEnv({
  ACCOUNTABLE_DB_PATH: tempDbPath,
  ACCOUNTABLE_TEST_AUTH: '1',
  ACCOUNTABLE_IGNORE_DOTENV: '1',
});
delete sharedEnv.DATABASE_URL;
delete sharedEnv.SUPABASE_URL;
delete sharedEnv.SUPABASE_PUBLISHABLE_KEY;

try {
  runStep('Backend unit tests & coverage (pytest)', 'uv run pytest --cov', sharedEnv);
  runStep('Frontend unit tests & coverage (vitest)', 'npm --workspace frontend run test', sharedEnv);
  if (!unitOnly) {
    runStep('End-to-end tests (playwright)', 'npx playwright test', sharedEnv);
  }
  console.log(`\n${unitOnly ? 'All unit test suites passed.' : 'All test suites passed.'}`);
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
