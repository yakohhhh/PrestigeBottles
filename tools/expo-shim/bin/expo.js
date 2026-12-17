#!/usr/bin/env node

const { spawn } = require('node:child_process');
const path = require('node:path');

const args = process.argv.slice(2);
const command = args[0];
const repoRoot = path.resolve(__dirname, '..', '..', '..');
const npmCommand = process.platform === 'win32' ? 'npm.cmd' : 'npm';

if (command !== 'start') {
  console.error('This repository is not an Expo app. Use `npm run dev` from the project root.');
  process.exit(1);
}

// Sans `npm --prefix mobile ci`, `npm --prefix mobile run start` trouve ce shim
// (node_modules/.bin de la racine) au lieu du vrai Expo : relancer `npm run mobile`
// le rappellerait sans fin, en tuant à chaque tour les serveurs des ports 3000/3001.
const invokedFromMobile = path.resolve(process.cwd()) === path.join(repoRoot, 'mobile');
if (invokedFromMobile || process.env.PB_EXPO_SHIM_ACTIVE === '1') {
  console.error('Expo is not installed in mobile/. Run `npm --prefix mobile ci`, then `npm run mobile`.');
  process.exit(1);
}

console.log('Starting mobile dev mode with Expo, Next.js, and NestJS.');

const child = spawn(npmCommand, ['run', 'mobile'], {
  cwd: repoRoot,
  env: { ...process.env, PB_EXPO_SHIM_ACTIVE: '1' },
  stdio: 'inherit',
});

child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }

  process.exit(code ?? 0);
});