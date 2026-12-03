#!/usr/bin/env node
/**
 * Démonstration reproductible du pipeline de données (docs/pipeline-donnees.md).
 *
 *   npm run demo:pipeline              instantané figé (docs/demo/donnees/), aucun appel réseau
 *   npm run demo:pipeline -- --live    API Open Prices et Frankfurter en direct
 *   npm run demo:pipeline -- --capturer  enregistre un nouvel instantané daté (puis s'arrête)
 *
 * Compile le backend si nécessaire, rejoue les synchronisations réelles
 * `frankfurter-bce` puis `open-prices` (et un rejeu) sur le stockage en
 * mémoire, et écrit docs/demo/rapport-pipeline.{md,json} (déterministes) et
 * docs/demo/rapport-pipeline-durees.md (durées mesurées).
 */
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = new Set(process.argv.slice(2));
const live = args.has('--live');
const DATA_DIR = join(root, 'docs/demo/donnees');
const OUT_DIR = join(root, 'docs/demo');

if (args.has('--capturer')) {
  const { captureOpenPrices, captureFxRates } = await import('./demo/capture.mjs');
  const openPrices = await captureOpenPrices();
  const fx = await captureFxRates(openPrices);
  const day = openPrices.capturedAt.slice(0, 10);
  const files = [
    [join(DATA_DIR, `open-prices-instantane-${day}.json`), openPrices],
    [join(DATA_DIR, `taux-bce-instantane-${day}.json`), fx],
  ];
  for (const [file, data] of files) writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);
  console.log(`Instantané enregistré (${openPrices.itemCount} prix, ${openPrices.requests.length} requêtes) :`);
  for (const [file] of files) console.log(`  ${relative(root, file)}`);
  process.exit(0);
}

// ── Compilation du backend si les sources sont plus récentes que dist/ ─────
const DIST = join(root, 'backend/dist/market-data/demo');
function newestSource(dir) {
  let newest = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) newest = Math.max(newest, newestSource(path));
    else if (entry.name.endsWith('.ts') && !entry.name.endsWith('.spec.ts')) newest = Math.max(newest, statSync(path).mtimeMs);
  }
  return newest;
}
function builtAt() {
  try {
    return Math.min(...['pipeline-demo.js', 'pipeline-report.js'].map((f) => statSync(join(DIST, f)).mtimeMs));
  } catch {
    return 0;
  }
}
if (builtAt() < newestSource(join(root, 'backend/src'))) {
  console.log('Compilation du backend (npm run build:backend)…');
  const build = spawnSync('npm', ['run', 'build:backend'], { cwd: root, stdio: 'inherit' });
  if (build.status !== 0) process.exit(build.status ?? 1);
}

// Les requêtes doivent être exactement celles de l'instantané : aucune surcharge d'environnement.
for (const name of ['OPEN_PRICES_API_URL', 'OPEN_PRICES_CATEGORIES', 'OPEN_PRICES_MAX_PAGES', 'OPEN_PRICES_QUERY_MIN_PRICE', 'FRANKFURTER_API_URL']) {
  delete process.env[name];
}

const require = createRequire(import.meta.url);
const { runPipelineDemo } = require(join(DIST, 'pipeline-demo.js'));
const { renderPipelineReport, renderDurations } = require(join(DIST, 'pipeline-report.js'));

function latestSnapshot(prefix) {
  const names = readdirSync(DATA_DIR).filter((name) => name.startsWith(prefix) && name.endsWith('.json')).sort();
  if (!names.length) throw new Error(`Aucun instantané ${prefix}*.json dans ${relative(root, DATA_DIR)}`);
  return join(DATA_DIR, names[names.length - 1]);
}

let options;
if (live) {
  options = { mode: 'direct', now: new Date() };
} else {
  const openPricesFile = latestSnapshot('open-prices-instantane-');
  const fxFile = latestSnapshot('taux-bce-instantane-');
  const openPrices = JSON.parse(readFileSync(openPricesFile, 'utf8'));
  const fx = JSON.parse(readFileSync(fxFile, 'utf8'));
  // Date de référence figée = date de capture : deux exécutions donnent le même rapport.
  options = { mode: 'instantane', openPrices, fx, now: new Date(openPrices.capturedAt) };
  console.log(`Instantanés : ${relative(root, openPricesFile)}, ${relative(root, fxFile)}`);
}

const { report, durations } = await runPipelineDemo(options);
const suffix = live ? '-direct' : '';
const durationsFile = `rapport-pipeline${suffix}-durees.md`;
writeFileSync(join(OUT_DIR, `rapport-pipeline${suffix}.json`), `${JSON.stringify(report, null, 2)}\n`);
writeFileSync(join(OUT_DIR, `rapport-pipeline${suffix}.md`), renderPipelineReport(report, { durationsFile }));
writeFileSync(join(OUT_DIR, durationsFile), renderDurations(durations, { generatedAt: new Date().toISOString(), mode: report.mode }));

const prices = report.runs[1];
console.log(`Open Prices : ${report.input.itemsReceived} prix reçus → ${prices.itemsInserted} observations écrites, ${prices.itemsRejected} refusées`);
for (const step of prices.steps) {
  const ms = durations.runs[1].steps.find((s) => s.name === step.name)?.durationMs ?? 0;
  const rejected = Object.entries(step.rejected).map(([k, v]) => `${k}=${v}`).join(', ');
  console.log(`  ${step.name.padEnd(15)} ${String(step.inCount).padStart(4)} → ${String(step.outCount).padEnd(4)} ${String(ms).padStart(7)} ms  ${rejected}`);
}
console.log(`Estimations explicables : ${report.estimates.length} ; rejeu : ${report.dedup.replay.inserted} insertion(s), ${report.dedup.replay.updated} mise(s) à jour, ${report.dedup.replay.unchanged} inchangée(s)`);
console.log(`Rapport : ${relative(root, join(OUT_DIR, `rapport-pipeline${suffix}.md`))} (+ .json, ${durationsFile})`);
