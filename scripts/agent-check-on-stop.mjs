import { spawnSync } from 'node:child_process';
import { readFileSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { stopHookReply } from './agent-hooks.mjs';
import { buildSharedEnv } from './runner.mjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function runQuickCheck(cwd) {
  const check = spawnSync('npm', ['run', '--silent', 'check:quick'], {
    cwd,
    encoding: 'utf8',
    shell: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: buildSharedEnv(),
    maxBuffer: 64 * 2 ** 20,
  });
  const output = [check.stdout, check.stderr, check.error?.message].filter(Boolean).join('\n');
  return { passed: check.status === 0, output };
}

const rawInput = readFileSync(0, 'utf8').trim();
const payload = rawInput ? JSON.parse(rawInput) : {};
const rawCwd = payload.cwd || payload.workspacePaths?.[0] || REPO_ROOT;
// Normalize Windows drive/path casing so Vitest V8 coverage does not double-count files.
const targetCwd = realpathSync.native(rawCwd);
const reply = stopHookReply(payload, () => runQuickCheck(targetCwd));
console.log(JSON.stringify(reply));
