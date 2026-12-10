// Starts the Python AI/ML service (:8000), Express API (:4000), and Vite dev server (:5173).
// Ctrl+C stops all running processes cleanly.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const isWindows = process.platform === 'win32';

const missing = ['server', 'web'].filter((dir) => !existsSync(path.join(root, dir, 'node_modules')));
if (missing.length) {
  console.error(`\n  Dependencies are not installed yet (${missing.join(', ')}).\n`);
  console.error('  Run this first, from the project root:');
  console.error('      npm run setup\n');
  console.error('  Then start everything with:  npm run dev\n');
  process.exit(1);
}

const children = [];

const runNpm = (label, script, dir) => {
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
      console.error('  The web app will answer requests with 500 until the API is running.');
    }
  });
};

const startPythonAi = () => {
  const aiDir = path.join(root, 'ai-service');
  if (!existsSync(path.join(aiDir, 'app', 'main.py'))) return;

  const venvPython = isWindows
    ? path.join(aiDir, '.venv', 'Scripts', 'python.exe')
    : path.join(aiDir, '.venv', 'bin', 'python');
  const pythonCmd = existsSync(venvPython) ? venvPython : isWindows ? 'python' : 'python3';

  const child = spawn(
    pythonCmd,
    ['-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', '8000'],
    { cwd: aiDir, stdio: ['ignore', 'pipe', 'pipe'] }
  );

  children.push(child);
  child.stdout.on('data', (data) => process.stdout.write(`[ai]  ${data}`));
  child.stderr.on('data', (data) => process.stderr.write(`[ai]  ${data}`));
  child.on('error', (err) => {
    console.warn(`[ai]  Python AI service did not start (${err.message}); Node fallback heuristics remain active.`);
  });
  child.on('exit', (code) => {
    if (code === 0 || code === null) return;
    console.warn(`[ai]  Python AI exited (${code}); Node fallback heuristics remain active.`);
  });
};

console.log('Starting Python AI on :8000, API on :4000, and web on :5173 …');
startPythonAi();
runNpm('api', 'dev', 'server');
runNpm('web', 'dev', 'web');

const shutdown = () => {
  for (const child of children) child.kill();
  process.exit(0);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
