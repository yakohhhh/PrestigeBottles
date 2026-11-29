/**
 * `npm run dev` : site + backend en arrière-plan, Expo au premier plan.
 *
 * Expo n'affiche le QR code et ses raccourcis (a, i, r…) que s'il écrit dans
 * un vrai terminal ; derrière `concurrently`, sa sortie est un tube et il
 * passe en mode non interactif, sans QR code. Ici, Expo hérite du terminal et
 * les journaux du site et du backend vont dans `mobile/.expo/serveurs.log`
 * (affichés en cas d'arrêt). Ctrl+C arrête tout.
 */
import { spawn } from 'node:child_process';
import { createWriteStream, mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const mobileDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rootDir = path.resolve(mobileDir, '..');
const logFile = path.join(mobileDir, '.expo', 'serveurs.log');
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const HEALTH_URL = 'http://127.0.0.1:3000/backend-api/health';

mkdirSync(path.dirname(logFile), { recursive: true });
const log = createWriteStream(logFile, { flags: 'w' });

console.log('▸ Démarrage du site (port 3000) et du backend (port 3001)…');
console.log(`  Journaux : ${path.relative(process.cwd(), logFile) || logFile}`);

// Groupe de processus à part : un seul signal arrête site, backend et leurs enfants.
const servers = spawn(npm, ['run', 'dev'], {
  cwd: rootDir,
  detached: process.platform !== 'win32',
  stdio: ['ignore', 'pipe', 'pipe'],
  env: { ...process.env, FORCE_COLOR: '0' },
});
servers.stdout.pipe(log);
servers.stderr.pipe(log);

let stopping = false;
let expo = null;

function stopServers() {
  if (servers.exitCode !== null) return;
  try {
    if (process.platform === 'win32') servers.kill();
    else process.kill(-servers.pid, 'SIGTERM');
  } catch {
    // déjà arrêtés
  }
}

function shutdown(code) {
  if (stopping) return;
  stopping = true;
  stopServers();
  if (expo && expo.exitCode === null) expo.kill('SIGINT');
  process.exitCode = code;
}

servers.on('exit', (code) => {
  if (stopping) return;
  const lines = (() => {
    try {
      return readFileSync(logFile, 'utf8').trim().split('\n').slice(-25).join('\n');
    } catch {
      return '';
    }
  })();
  console.error(`\n✖ Le site ou le backend s'est arrêté (code ${code}). Dernières lignes de ${logFile} :\n${lines}\n`);
  shutdown(code ?? 1);
});

// Signale une fois que l'API répond (sans gêner l'affichage d'Expo plus tard).
(async () => {
  const deadline = Date.now() + 180_000;
  while (!stopping && Date.now() < deadline) {
    try {
      const res = await fetch(HEALTH_URL, { signal: AbortSignal.timeout(5000) });
      if (res.ok) {
        console.log('✔ API prête : http://localhost:3000/backend-api');
        return;
      }
    } catch {
      // pas encore prête
    }
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
  if (!stopping) console.warn(`⚠ L'API ne répond pas encore après 3 min : voir ${logFile}`);
})();

// Expo au premier plan, dans le vrai terminal : QR code et raccourcis.
expo = spawn(npm, ['run', 'start', '--', ...process.argv.slice(2)], { cwd: mobileDir, stdio: 'inherit' });
expo.on('exit', (code) => shutdown(code ?? 0));

for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => shutdown(0));
process.on('exit', stopServers);
