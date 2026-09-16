import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { setTimeout } from 'node:timers/promises';

const children = [];
let startupError;
function start(args, cwd) {
  const child = spawn(process.execPath, args, { cwd, stdio: 'inherit', env: { ...process.env, NODE_ENV: 'production' } });
  child.on('error', (error) => { startupError = error; });
  children.push(child);
}
async function check(url, json = false) {
  for (let attempt = 0; attempt < 40; attempt++) {
    if (startupError) throw startupError;
    if (children.some((child) => child.exitCode !== null)) throw new Error('Application exited before smoke checks completed.');
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(6000) });
      assert.equal(response.status, 200, url);
      if (json) assert.equal((await response.json()).status, 'ok');
      console.log(`OK ${url}`);
      return;
    } catch (error) {
      if (attempt === 39) throw error;
      await setTimeout(500);
    }
  }
}
try {
  start(['dist/main.js'], new URL('../backend/', import.meta.url));
  start(['node_modules/next/dist/bin/next', 'start', '--port', '3000'], new URL('../', import.meta.url));
  await check('http://127.0.0.1:3001/api/health', true);
  await check('http://127.0.0.1:3000/');
  await check('http://127.0.0.1:3000/dashboard');
  await check('http://127.0.0.1:3000/backend-api/health', true);
} finally {
  for (const child of children) child.kill('SIGTERM');
}
