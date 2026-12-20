import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { buildSharedEnv } from './runner.mjs';

const tempDbPath = path.join(os.tmpdir(), `accountable-dev-test-auth-${Date.now()}-${process.pid}.db`);
const env = buildSharedEnv({
  ACCOUNTABLE_DB_PATH: tempDbPath,
  ACCOUNTABLE_TEST_AUTH: '1',
  ACCOUNTABLE_IGNORE_DOTENV: '1',
});

delete env.DATABASE_URL;
delete env.SUPABASE_URL;
delete env.SUPABASE_PUBLISHABLE_KEY;

console.log(`Starting Accountable in offline test-auth mode (SQLite: ${tempDbPath})`);

const child = spawn('npm run dev', {
  stdio: 'inherit',
  shell: true,
  env,
});

function cleanup() {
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

child.on('exit', (code) => {
  cleanup();
  process.exit(code ?? 0);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    child.kill(signal);
  });
}
