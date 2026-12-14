import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

export function buildSharedEnv(extraEnv = {}) {
  const localBin = path.join(os.homedir(), '.local', 'bin');
  const pathSep = process.platform === 'win32' ? ';' : ':';
  const currentPath = process.env.PATH || '';
  const envPath =
    fs.existsSync(localBin) && !currentPath.includes(localBin)
      ? `${localBin}${pathSep}${currentPath}`
      : currentPath;

  return {
    ...process.env,
    ...extraEnv,
    PATH: envPath,
  };
}

export function runStep(label, commandLine, env) {
  console.log(`\n=== ${label} ===`);
  const result = spawnSync(commandLine, {
    stdio: 'inherit',
    shell: true,
    env,
  });
  if (result.status !== 0) {
    throw new Error(`${label} failed with exit code ${result.status ?? 1}`);
  }
}
