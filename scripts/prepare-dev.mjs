import { execFileSync } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { setTimeout as delay } from 'node:timers/promises';

const ports = [3000, 3001];
const nextLockPath = path.join(process.cwd(), '.next', 'dev', 'lock');

function getListeningPids(port) {
  try {
    const output = execFileSync('lsof', ['-tiTCP:' + String(port), '-sTCP:LISTEN'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();

    if (!output) {
      return [];
    }

    return [...new Set(output.split('\n').map((value) => Number(value.trim())).filter(Number.isInteger))];
  } catch {
    return [];
  }
}

function isAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

async function stopPid(pid) {
  if (!isAlive(pid)) {
    return;
  }

  try {
    process.kill(pid, 'SIGTERM');
  } catch {
    return;
  }

  for (let attempt = 0; attempt < 10; attempt += 1) {
    if (!isAlive(pid)) {
      return;
    }
    await delay(150);
  }

  try {
    process.kill(pid, 'SIGKILL');
  } catch {
    // Ignore processes that already exited.
  }
}

async function cleanupPorts() {
  const pids = [...new Set(ports.flatMap(getListeningPids))];

  if (pids.length === 0) {
    return;
  }

  console.log(`Cleaning stale dev processes: ${pids.join(', ')}`);
  await Promise.all(pids.map(stopPid));
}

async function main() {
  await cleanupPorts();

  if (existsSync(nextLockPath)) {
    rmSync(nextLockPath, { force: true });
    console.log('Removed stale Next.js dev lock');
  }
}

await main();