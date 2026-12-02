/** Runs the Vite dev server (HMR) and the team/leaderboard server together. */
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const children = [];

function run(name, cmd, args, env = {}) {
  const child = spawn(cmd, args, { cwd: root, stdio: 'inherit', env: { ...process.env, ...env } });
  child.on('exit', (code) => {
    console.log(`[${name}] exited with ${code}`);
    for (const c of children) if (c !== child) c.kill('SIGTERM');
    process.exit(code ?? 0);
  });
  children.push(child);
  return child;
}

run('core', process.execPath, ['scripts/build-server.mjs']);
setTimeout(() => {
  run('server', process.execPath, ['server/index.mjs'], { PORT: '3000' });
  run('vite', process.execPath, ['node_modules/vite/bin/vite.js', '--host', '0.0.0.0', '--port', '5173']);
}, 900);

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    for (const c of children) c.kill(sig);
    process.exit(0);
  });
}
