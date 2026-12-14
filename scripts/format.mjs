import { buildSharedEnv, runStep } from './runner.mjs';

const sharedEnv = buildSharedEnv();

try {
  runStep('Format backend (ruff format)', 'uv run ruff format backend', sharedEnv);
  runStep('Format frontend (prettier)', 'npm --workspace frontend run format', sharedEnv);
  console.log('\nFormatting complete.');
} catch (error) {
  console.error(`\nFormat failed: ${error.message}`);
  process.exitCode = 1;
}
