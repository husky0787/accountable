import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

function extraBinDirs() {
  const dirs = [path.join(os.homedir(), '.local', 'bin')];
  if (process.platform === 'win32' && process.env.LOCALAPPDATA) {
    const wingetDir = path.join(process.env.LOCALAPPDATA, 'Microsoft', 'WinGet', 'Packages');
    if (fs.existsSync(wingetDir)) {
      for (const entry of fs.readdirSync(wingetDir)) {
        if (entry.startsWith('Gitleaks.Gitleaks_')) {
          dirs.push(path.join(wingetDir, entry));
        }
      }
    }
  }
  return dirs.filter((dir) => fs.existsSync(dir));
}

export function buildSharedEnv(extraEnv = {}) {
  const pathSep = process.platform === 'win32' ? ';' : ':';
  const currentPath = process.env.PATH || '';
  const missingDirs = extraBinDirs().filter((dir) => !currentPath.includes(dir));
  const envPath = missingDirs.length > 0 ? `${missingDirs.join(pathSep)}${pathSep}${currentPath}` : currentPath;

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
