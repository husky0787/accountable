import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildSharedEnv, runStep } from './runner.mjs';

const unitOnly = process.argv.includes('--unit-only');
const runTag = `${Date.now()}-${process.pid}`;
const tempDbPath = path.join(os.tmpdir(), `accountable-test-${runTag}.db`);
const coverageFile = path.join(os.tmpdir(), `accountable-coverage-${runTag}`);
const pytestBaseTemp = `.pytest_cache/tmp-${runTag}`;
const vitestCoverageRelDir = `coverage/tmp-${runTag}`;
const vitestCoveragePath = path.join('frontend', vitestCoverageRelDir);

const sharedEnv = buildSharedEnv({
  ACCOUNTABLE_DB_PATH: tempDbPath,
  ACCOUNTABLE_TEST_AUTH: '1',
  ACCOUNTABLE_IGNORE_DOTENV: '1',
  COVERAGE_FILE: coverageFile,
});
delete sharedEnv.DATABASE_URL;
delete sharedEnv.SUPABASE_URL;
delete sharedEnv.SUPABASE_PUBLISHABLE_KEY;

try {
  fs.mkdirSync('.pytest_cache', { recursive: true });
  runStep('Agent hooks unit tests (node:test)', 'node --test scripts/agent-hooks.test.mjs', sharedEnv);
  runStep(
    'Backend unit tests & coverage (pytest)',
    `uv run pytest --cov --basetemp=${pytestBaseTemp}`,
    sharedEnv,
  );
  runStep(
    'Frontend unit tests & coverage (vitest)',
    `npm --workspace frontend run test -- --coverage.reportsDirectory=${vitestCoverageRelDir}`,
    sharedEnv,
  );
  if (!unitOnly) {
    runStep('End-to-end tests (playwright)', 'npx playwright test', sharedEnv);
  }
  console.log(`\n${unitOnly ? 'All unit test suites passed.' : 'All test suites passed.'}`);
} catch (error) {
  console.error(`\nTest run failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  for (const baseFile of [tempDbPath, coverageFile]) {
    for (const suffix of ['', '-wal', '-shm', '-journal']) {
      const file = `${baseFile}${suffix}`;
      if (fs.existsSync(file)) {
        try {
          fs.unlinkSync(file);
        } catch {
          // ignore cleanup lock errors on Windows
        }
      }
    }
  }
  for (const dir of [pytestBaseTemp, vitestCoveragePath]) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // ignore cleanup lock errors on Windows
    }
  }
}
