import { spawnSync } from 'node:child_process';
import { buildSharedEnv, runStep } from './runner.mjs';

const quick = process.argv.includes('--quick');
const sharedEnv = buildSharedEnv();

function ensureEnvNotTracked() {
  const tracked = spawnSync('git ls-files --error-unmatch .env', {
    stdio: 'ignore',
    shell: true,
    env: sharedEnv,
  });
  if (tracked.status === 0) {
    throw new Error('.env is tracked in git; it must remain git-ignored.');
  }
  const history = spawnSync('git log --all --oneline -- .env', {
    encoding: 'utf8',
    shell: true,
    env: sharedEnv,
  });
  if (history.status !== 0) {
    throw new Error('Failed to check git history for .env');
  }
  if (history.stdout.trim().length > 0) {
    throw new Error('.env appears in git commit history.');
  }
}

try {
  console.log('\n=== Secrets scan (gitleaks) ===');
  ensureEnvNotTracked();
  runStep('Gitleaks git history scan', 'gitleaks git --no-banner --redact', sharedEnv);
  runStep('Gitleaks working tree scan', 'gitleaks dir --no-banner --redact .', sharedEnv);

  runStep('Backend format check (ruff format)', 'uv run ruff format --check backend', sharedEnv);
  runStep('Backend lint & complexity check (ruff check)', 'uv run ruff check backend', sharedEnv);
  runStep('Backend type check (ty)', 'uv run ty check backend', sharedEnv);

  runStep('Frontend format check (prettier)', 'npm --workspace frontend run format:check', sharedEnv);
  runStep('Frontend lint & complexity check (eslint)', 'npm --workspace frontend run lint', sharedEnv);
  runStep('Frontend type check (tsc)', 'npm --workspace frontend run typecheck', sharedEnv);

  if (quick) {
    runStep('Unit tests & coverage (quick)', 'node scripts/test.mjs --unit-only', sharedEnv);
  } else {
    runStep('All tests & coverage (npm test)', 'npm test', sharedEnv);
  }

  console.log(`\n${quick ? 'Quick check passed.' : 'All checks passed.'}`);
} catch (error) {
  console.error(`\nCheck failed: ${error.message}`);
  process.exitCode = 1;
}
