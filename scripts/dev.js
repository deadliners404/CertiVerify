// Starts the API and the Vite dev server together, with no extra dependency.
// Ctrl+C stops both.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const isWindows = process.platform === 'win32';

// Fail with an instruction instead of a cryptic "vite is not recognized".
const missing = ['server', 'web'].filter((dir) => !existsSync(path.join(root, dir, 'node_modules')));
if (missing.length) {
  console.error(`\n  Dependencies are not installed yet (${missing.join(', ')}).\n`);
  console.error('  Run this first, from the project root:');
  console.error('      npm run setup\n');
  console.error('  Then start everything with:  npm run dev\n');
  process.exit(1);
}

const children = [];

const run = (label, script, dir) => {
  // On Windows npm is a .cmd shim, which needs a shell. A single command string
  // keeps Node from printing the DEP0190 "shell with args" warning.
  const child = isWindows
    ? spawn(`npm run ${script}`, { cwd: path.join(root, dir), shell: true, stdio: ['ignore', 'pipe', 'pipe'] })
    : spawn('npm', ['run', script], { cwd: path.join(root, dir), stdio: ['ignore', 'pipe', 'pipe'] });

  children.push(child);

  child.stdout.on('data', (data) => process.stdout.write(`[${label}] ${data}`));
  child.stderr.on('data', (data) => process.stderr.write(`[${label}] ${data}`));
  child.on('exit', (code) => {
    if (code === 0 || code === null) return;
    console.error(`\n[${label}] exited with code ${code}`);
    if (label === 'api') {
      console.error('  The web app will answer every request with 500 until the API is running.');
      console.error('  Read the [api] lines above: the usual cause is that the in-memory MongoDB');
      console.error('  binary could not download. Fix: connect once, or install MongoDB and set');
      console.error('  MONGODB_URI in server/.env (see README → Troubleshooting).\n');
    }
  });
};

console.log('Starting API on :4000 and web on :5173 …');
run('api', 'dev', 'server');
run('web', 'dev', 'web');

const shutdown = () => {
  for (const child of children) child.kill();
  process.exit(0);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
