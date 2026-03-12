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

console.log('Starting mobile dev mode with Expo, Next.js, and NestJS.');

const child = spawn(npmCommand, ['run', 'mobile'], {
  cwd: repoRoot,
  stdio: 'inherit',
});

child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }

  process.exit(code ?? 0);
});