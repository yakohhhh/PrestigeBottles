import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { args as argsCollecte } from './collecter.mjs';
import { estJour, jourValide } from './dates.mjs';
import { releveDuMois } from './veille.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const node = (script, ...argv) => spawnSync(process.execPath, [join(root, script), ...argv], { encoding: 'utf8' });

test('estJour : format AAAA-MM-JJ et jour qui existe au calendrier', () => {
  for (const jour of ['2026-12-01', '2028-02-29', '2000-02-29', '2026-01-31']) assert.equal(estJour(jour), true, jour);
  for (const jour of ['2026-02-30', '2027-02-29', '1900-02-29', '2026-04-31', '2026-13-01', '2026-00-10', '2026-12-32', '2026-1-01', '01/12/2026', '2026-12-01T00:00:00Z', '', null, undefined, 20261201]) {
    assert.equal(estJour(jour), false, String(jour));
  }
});

test('jourValide : message qui nomme l’option, la valeur et la raison', () => {
  assert.equal(jourValide('2026-11-30', '--jour'), '2026-11-30');
  assert.throws(() => jourValide('2026-02-30', '--date'), { message: "--date attend une date AAAA-MM-JJ qui existe (ce jour n'existe pas) : « 2026-02-30 »" });
  assert.throws(() => jourValide('30/02/2026', '--version'), { message: '--version attend une date AAAA-MM-JJ qui existe (format attendu AAAA-MM-JJ) : « 30/02/2026 »' });
  assert.throws(() => jourValide(undefined, '--jour'), /: aucune valeur$/);
});

test('export-cotes --date : une date impossible arrête le script (code 1), aucune sortie', () => {
  const sortie = join(mkdtempSync(join(tmpdir(), 'export-date-')), 'cotes.json');
  for (const date of ['2026-02-30', '2026-13-01', '2026-2-3']) {
    const result = node('scripts/export-cotes.mjs', '--date', date, '--sortie', sortie);
    assert.equal(result.status, 1, date);
    assert.match(result.stderr, new RegExp(`--date attend une date AAAA-MM-JJ qui existe .*« ${date} »`));
    assert.equal(result.stdout, '');
  }
  assert.equal(node('scripts/export-cotes.mjs', '--date').status, 1);
});

test('mettre-a-jour --version / --jour : une date impossible arrête le script (code 1) avant toute écriture', () => {
  const result = node('scripts/faits-publics/mettre-a-jour.mjs', '--version', '2026-02-30');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /--version attend une date AAAA-MM-JJ qui existe \(ce jour n'existe pas\) : « 2026-02-30 »/);
  assert.doesNotMatch(result.stdout, /artefacts dans/);
  const jour = node('scripts/faits-publics/mettre-a-jour.mjs', '--jour', '2026-11-31');
  assert.equal(jour.status, 1);
  assert.match(jour.stderr, /--jour attend une date/);
});

test('collecter --jour : date qui existe exigée', () => {
  assert.equal(argsCollecte(['--jour', '2026-12-01']).jour, '2026-12-01');
  assert.throws(() => argsCollecte(['--jour', '2026-02-30']), /--jour attend une date AAAA-MM-JJ qui existe/);
  assert.throws(() => argsCollecte(['--jour']), /aucune valeur/);
  const result = node('scripts/faits-publics/collecter.mjs', '--jour', '2026-02-30', '--sources', 'aucune');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /--jour attend une date/);
});

test('veille releve / releve-collecte : date qui existe exigée', () => {
  assert.equal(releveDuMois('2026-11', '2026-12-01'), '2026-11-30');
  assert.throws(() => releveDuMois('2026-11', '2026-11-31'), /releve : jour attend une date AAAA-MM-JJ qui existe/);
  const releve = node('scripts/faits-publics/veille.mjs', 'releve', '2026-02', '2026-02-30');
  assert.equal(releve.status, 1);
  assert.match(releve.stderr, /ce jour n'existe pas/);
  const dossier = mkdtempSync(join(tmpdir(), 'veille-date-'));
  writeFileSync(join(dossier, 'collecte.json'), JSON.stringify({ releve: '2026-02-30' }));
  const collecte = node('scripts/faits-publics/veille.mjs', 'releve-collecte', join(dossier, 'collecte.json'));
  assert.equal(collecte.status, 1);
  assert.match(collecte.stderr, /sans date de relevé lisible/);
});
