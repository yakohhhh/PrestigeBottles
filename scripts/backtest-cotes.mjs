#!/usr/bin/env node
/**
 * Backtest de la cote (#70, docs/valuation.md « Backtest ») : pour chaque vente
 * réalisée du jeu « faits publics », la cote est recalculée avec les seules
 * observations antérieures, puis comparée au prix payé.
 *
 *   npm run backtest:cotes                      instantané de taux BCE versionné, aucun appel réseau
 *   npm run backtest:cotes -- --n-min 30        seuil « non mesurable » (défaut 20)
 *   npm run backtest:cotes -- --capturer        nouvel instantané des taux BCE (réseau), puis s'arrête
 *
 * Compile le backend si nécessaire, rejoue le pipeline réel en mémoire et
 * écrit docs/demo/backtest-cotes.{md,json} (déterministes).
 */
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const DATA_DIR = join(root, 'docs/demo/donnees');
const OUT_DIR = join(root, 'docs/demo');
const DIST = join(root, 'backend/dist/market');
const FRANKFURTER = 'https://api.frankfurter.dev/v1';

function args(argv) {
  const out = { capturer: false, nMin: 20 };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--capturer') out.capturer = true;
    else if (argv[i] === '--n-min') out.nMin = Number(argv[++i]);
    else throw new Error(`Argument inconnu : ${argv[i]}`);
  }
  if (!Number.isInteger(out.nMin) || out.nMin < 1) throw new Error('--n-min attend un entier ≥ 1');
  return out;
}
const options = args(process.argv.slice(2));

// ── Compilation du backend si les sources sont plus récentes que dist/ ─────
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
    return Math.min(...['backtest.js', 'backtest-data.js', 'cote.js'].map((f) => statSync(join(DIST, f)).mtimeMs));
  } catch {
    return 0;
  }
}
if (builtAt() < newestSource(join(root, 'backend/src'))) {
  console.log('Compilation du backend (npm run build:backend)…');
  const build = spawnSync('npm', ['run', 'build:backend'], { cwd: root, stdio: 'inherit' });
  if (build.status !== 0) process.exit(build.status ?? 1);
}
// Les requêtes de change doivent être celles de l'instantané : aucune surcharge d'environnement.
delete process.env.FRANKFURTER_API_URL;

const require = createRequire(import.meta.url);
const { runCoteBacktest, renderBacktestMarkdown } = require(join(DIST, 'backtest.js'));
const { backtestFxWindows, loadFaitsPublicsLots } = require(join(DIST, 'backtest-data.js'));

if (options.capturer) {
  const rates = {};
  const requests = [];
  for (const window of backtestFxWindows()) {
    const url = `${FRANKFURTER}/${window.start}..${window.end}?base=EUR&symbols=${window.symbols.join(',')}`;
    const response = await fetch(url, { headers: { 'User-Agent': 'PrestigeBottles/1.0 (backtest des cotes)' } });
    if (!response.ok) throw new Error(`${url} : HTTP ${response.status}`);
    const payload = await response.json();
    for (const [day, row] of Object.entries(payload.rates ?? {})) rates[day] = { ...(rates[day] ?? {}), ...row };
    requests.push(url);
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  const capturedAt = new Date().toISOString();
  const ordered = Object.fromEntries(Object.keys(rates).sort().map((day) => [day, Object.fromEntries(Object.keys(rates[day]).sort().map((code) => [code, rates[day][code]]))]));
  const snapshot = {
    source: 'Banque centrale européenne — taux de référence, via Frankfurter (api.frankfurter.dev)',
    licence: 'Données publiques BCE (reproduction fidèle, source citée) ; Frankfurter, service libre (MIT) sans clé',
    documentation: 'https://frankfurter.dev',
    capturedAt,
    requests,
    rates: ordered,
  };
  const file = join(DATA_DIR, `taux-bce-backtest-${capturedAt.slice(0, 10)}.json`);
  // Une ligne par jour : fichier compact et lisible en revue.
  const body = Object.entries(ordered).map(([day, row]) => `    ${JSON.stringify(day)}: ${JSON.stringify(row)}`).join(',\n');
  const head = JSON.stringify({ ...snapshot, rates: undefined }, null, 2).replace(/\n}$/, '');
  writeFileSync(file, `${head},\n  "rates": {\n${body}\n  }\n}\n`);
  console.log(`Instantané enregistré : ${relative(root, file)} (${requests.length} requêtes, ${Object.keys(ordered).length} jours)`);
  process.exit(0);
}

const names = readdirSync(DATA_DIR).filter((name) => name.startsWith('taux-bce-backtest-') && name.endsWith('.json')).sort();
if (!names.length) throw new Error(`Aucun instantané taux-bce-backtest-*.json dans ${relative(root, DATA_DIR)} : lancer --capturer`);
const fxFile = join(DATA_DIR, names[names.length - 1]);
const snapshot = JSON.parse(readFileSync(fxFile, 'utf8'));
const data = await loadFaitsPublicsLots(snapshot);
const rejected = Object.entries(data.rejected).map(([reason, n]) => `${reason} = ${n}`).join(', ');
const dataset = {
  'Jeu « faits publics »': `version ${data.version}, ${data.rows} lignes, ${data.stored} observations écrites par le pipeline${rejected ? ` (refus : ${rejected})` : ' (aucun refus)'}`,
  'Change': `taux BCE du jour de chaque vente, instantané \`${relative(root, fxFile)}\` (capturé le ${snapshot.capturedAt.slice(0, 10)})`,
};
const report = runCoteBacktest(data.lots, { minMeasurable: options.nMin, dataset });
writeFileSync(join(OUT_DIR, 'backtest-cotes.json'), `${JSON.stringify(report, null, 2)}\n`);
writeFileSync(join(OUT_DIR, 'backtest-cotes.md'), renderBacktestMarkdown(report));

const production = report.variants[0].segments.find((s) => s.id === 'tous');
console.log(`Backtest : ${report.targets} ventes cibles, ${production.estimated} estimées, abstention ${(production.abstentionRate * 100).toFixed(1)} %`);
for (const variant of report.variants) {
  const all = variant.segments.find((s) => s.id === 'tous');
  const error = all.measurable ? `${(all.medianAbsPctError * 100).toFixed(1)} %` : `non mesurable (n = ${all.estimated})`;
  console.log(`  ${variant.id.padEnd(14)} estimées ${String(all.estimated).padStart(3)}  erreur médiane ${error}  couverture ${all.measurable ? `${(all.p25p75Coverage * 100).toFixed(1)} %` : '—'}`);
}
console.log(`Rapport : ${relative(root, join(OUT_DIR, 'backtest-cotes.md'))} (+ .json)`);
