import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { cleanupPorts, partitionListeners } from './prepare-dev.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const shim = path.join(repoRoot, 'tools', 'expo-shim', 'bin', 'expo.js');

test('prepare-dev only stops dev servers started from this checkout', () => {
  const root = '/work/prestigebottles';
  const listeners = [
    { port: 3000, pid: 10, cwd: root },
    { port: 3001, pid: 11, cwd: `${root}/backend` },
    { port: 3000, pid: 12, cwd: '/work/other-project' },
    { port: 3001, pid: 13, cwd: `${root}/.context/wt-265` },
    { port: 3001, pid: 14, cwd: null },
  ];
  const { stale, foreign } = partitionListeners(listeners, root);
  assert.deepEqual(stale.map((listener) => listener.pid), [10, 11]);
  assert.deepEqual(foreign.map((listener) => listener.pid), [12, 13, 14]);
});

test('prepare-dev never stops a foreign process and fails so the user can free the port', async () => {
  const root = '/work/prestigebottles';
  const stopped = [];
  const errors = [];
  const report = { log() {}, error: (message) => errors.push(message) };
  const list = () => [
    { port: 3000, pid: 10, cwd: root },
    { port: 3001, pid: 12, cwd: '/work/other-project' },
  ];
  assert.equal(await cleanupPorts(root, { list, stop: (pid) => stopped.push(pid), report }), false);
  assert.deepEqual(stopped, [10]);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /Port 3001 is used by PID 12 \(\/work\/other-project\)/);

  stopped.length = 0;
  assert.equal(await cleanupPorts(root, { list: () => [{ port: 3001, pid: 11, cwd: `${root}/backend` }], stop: (pid) => stopped.push(pid), report }), true);
  assert.deepEqual(stopped, [11]);
});

/** Lance le shim Expo avec un faux `npm` qui note son appel au lieu de démarrer les serveurs. */
function runShim(cwd, env = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), 'pb-expo-shim-'));
  const marker = path.join(dir, 'npm-called');
  const fakeNpm = path.join(dir, 'npm');
  writeFileSync(fakeNpm, `#!/bin/sh\nprintf '%s' "$PB_EXPO_SHIM_ACTIVE" > "${marker}"\n`);
  chmodSync(fakeNpm, 0o755);
  try {
    const result = spawnSync(process.execPath, [shim, 'start'], {
      cwd,
      encoding: 'utf8',
      env: { ...process.env, PB_EXPO_SHIM_ACTIVE: '', ...env, PATH: `${dir}${path.delimiter}${path.dirname(process.execPath)}` },
    });
    return { status: result.status, stderr: result.stderr, npmCalledWith: existsSync(marker) ? readFileSync(marker, 'utf8') : null };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('expo shim stops instead of relaunching npm run mobile when mobile dependencies are missing', { skip: process.platform === 'win32' }, () => {
  const result = runShim(path.join(repoRoot, 'mobile'));
  assert.equal(result.status, 1);
  assert.equal(result.npmCalledWith, null);
  assert.match(result.stderr, /npm --prefix mobile ci/);
});

test('expo shim refuses a nested launch', { skip: process.platform === 'win32' }, () => {
  const result = runShim(repoRoot, { PB_EXPO_SHIM_ACTIVE: '1' });
  assert.equal(result.status, 1);
  assert.equal(result.npmCalledWith, null);
});

test('expo shim started from the root launches npm run mobile once, marked as nested', { skip: process.platform === 'win32' }, () => {
  const result = runShim(repoRoot);
  assert.equal(result.status, 0);
  assert.equal(result.npmCalledWith, '1');
});
