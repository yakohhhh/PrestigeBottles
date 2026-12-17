import { execFileSync } from 'node:child_process';
import { existsSync, realpathSync, rmSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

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

/** Dossier de travail d'un processus (lsof), ou null s'il est illisible. */
function processCwd(pid) {
  try {
    const output = execFileSync('lsof', ['-a', '-p', String(pid), '-d', 'cwd', '-Fn'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    const line = output.split('\n').find((value) => value.startsWith('n'));
    return line ? line.slice(1) : null;
  } catch {
    return null;
  }
}

/**
 * Sépare les processus à l'écoute sur les ports de dev : seuls ceux lancés depuis
 * ce checkout (`npm run dev` : Next à la racine, Nest dans backend/) sont des
 * restes à arrêter ; tout autre processus (autre checkout, autre projet) est laissé.
 */
export function partitionListeners(listeners, repoRoot) {
  const ownDirs = new Set([repoRoot, path.join(repoRoot, 'backend')].map((dir) => path.resolve(dir)));
  const stale = [];
  const foreign = [];
  for (const listener of listeners) {
    if (listener.cwd && ownDirs.has(path.resolve(listener.cwd))) stale.push(listener);
    else foreign.push(listener);
  }
  return { stale, foreign };
}

function listListeners() {
  return ports.flatMap((port) => getListeningPids(port).map((pid) => ({ port, pid, cwd: processCwd(pid) })));
}

/**
 * Arrête les restes de ce checkout ; renvoie false (sans rien tuer d'autre) si un
 * processus étranger occupe un port de dev.
 */
export async function cleanupPorts(repoRoot, { list = listListeners, stop = stopPid, report = console } = {}) {
  const { stale, foreign } = partitionListeners(list(), repoRoot);

  if (stale.length > 0) {
    const pids = [...new Set(stale.map((listener) => listener.pid))];
    report.log(`Cleaning stale dev processes from this checkout: ${pids.join(', ')}`);
    await Promise.all(pids.map((pid) => stop(pid)));
  }

  for (const { port, pid, cwd } of foreign) {
    report.error(`Port ${port} is used by PID ${pid} (${cwd ?? 'unknown directory'}), not started from this checkout: stop it, then retry.`);
  }
  return foreign.length === 0;
}

async function main() {
  const repoRoot = realpathSync(process.cwd());
  if (!(await cleanupPorts(repoRoot))) {
    process.exitCode = 1;
    return;
  }

  if (existsSync(nextLockPath)) {
    rmSync(nextLockPath, { force: true });
    console.log('Removed stale Next.js dev lock');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
