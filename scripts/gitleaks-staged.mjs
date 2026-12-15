import { spawnSync } from 'node:child_process';
import { buildSharedEnv } from './runner.mjs';

const sharedEnv = buildSharedEnv();

const probe = spawnSync('gitleaks', ['version'], {
  stdio: 'ignore',
  shell: true,
  env: sharedEnv,
});

if (probe.status !== 0) {
  console.error(
    'The secrets check needs gitleaks, which is not installed or not on PATH.\n' +
      'Install it from https://github.com/gitleaks/gitleaks#installing (on Windows: winget install Gitleaks.Gitleaks) and try again.',
  );
  process.exit(1);
}

const scan = spawnSync('gitleaks', ['git', '--pre-commit', '--staged', '--redact', '--no-banner', '--verbose'], {
  stdio: 'inherit',
  shell: true,
  env: sharedEnv,
});

process.exit(scan.status ?? 1);
