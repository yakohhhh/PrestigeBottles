import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { exportCsv, exporterCotes, prix75cl } from '../export-cotes.mjs';
import { quotedVintages } from './regles.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const SCRIPT = join(root, 'scripts/export-cotes.mjs');
const { FAITS_PUBLICS, FAITS_PUBLICS_VERSION } = await import(pathToFileURL(join(root, 'backend/src/market-data/faits-publics.data.ts')).href);
const { REFERENTIEL_WINES } = await import(pathToFileURL(join(root, 'backend/src/market-data/referentiel.data.ts')).href);
const options = { version: FAITS_PUBLICS_VERSION, date: FAITS_PUBLICS_VERSION, referentiel: REFERENTIEL_WINES };

test('export identique d’une exécution à l’autre (JSON et CSV)', () => {
  const first = execFileSync(process.execPath, [SCRIPT], { encoding: 'utf8' });
  const second = execFileSync(process.execPath, [SCRIPT], { encoding: 'utf8' });
  assert.equal(first, second);
  assert.ok(first.length > 1000);
  const a = mkdtempSync(join(tmpdir(), 'export-'));
  const b = mkdtempSync(join(tmpdir(), 'export-'));
  execFileSync(process.execPath, [SCRIPT, '--csv', a]);
  execFileSync(process.execPath, [SCRIPT, '--csv', b]);
  for (const name of ['cotes-ventes.csv', 'prix-detail.csv']) assert.equal(readFileSync(join(a, name), 'utf8'), readFileSync(join(b, name), 'utf8'), name);
});

test("l'ordre des lignes du jeu ne change pas l'export", () => {
  const shuffled = [...FAITS_PUBLICS].reverse();
  const swapped = [...FAITS_PUBLICS.slice(100), ...FAITS_PUBLICS.slice(0, 100)];
  const reference = JSON.stringify(exporterCotes(FAITS_PUBLICS, options));
  assert.equal(JSON.stringify(exporterCotes(shuffled, options)), reference);
  assert.equal(JSON.stringify(exporterCotes(swapped, options)), reference);
});

test('les cotes sont celles du jeu (≥ 3 ventes conclues sur 36 mois), prix de détail à part', () => {
  const data = exporterCotes(FAITS_PUBLICS, options);
  const expected = quotedVintages(FAITS_PUBLICS, FAITS_PUBLICS_VERSION).map(([key]) => key).sort();
  assert.deepEqual(data.cotes.map((cote) => `${cote.vin} ${cote.millesime}`).sort(), expected);
  for (const cote of data.cotes) {
    assert.ok(cote.ventes >= 3, cote.vin);
    assert.equal(cote.detail.length, cote.ventes);
    assert.ok(cote.detail.every((sale) => sale.nature !== 'prix_marchand'));
    assert.ok(cote.ventesDistinctes <= cote.ventes);
  }
  assert.equal(data.prixDeDetail.length, FAITS_PUBLICS.filter((row) => row.kind === 'prix_marchand').length);
  assert.ok(data.prixDeDetail.every((row) => row.nature === 'prix_marchand'));
  assert.deepEqual(data.totaux, { cotes: data.cotes.length, ventes: data.cotes.reduce((s, c) => s + c.ventes, 0), prixDeDetail: data.prixDeDetail.length });
  const csv = exportCsv(data);
  assert.equal(csv['cotes-ventes.csv'].trim().split('\n').length, data.totaux.ventes + 1);
  assert.equal(csv['prix-detail.csv'].trim().split('\n').length, data.totaux.prixDeDetail + 1);
  assert.doesNotMatch(csv['cotes-ventes.csv'], /prix_marchand/);
});

test('une cote exportée porte ses ventes (lignes fictives ajoutées au jeu réel)', () => {
  const sale = (n) => ({
    wine_name: 'Sassicaia', producer: 'Tenuta San Guido', vintage: '2019', wine_type: 'vin_rouge',
    kind: 'enchere_frais_inclus', price: 300 + n, currency: 'EUR', format: 'bouteille', lot_quantity: 1, includes_buyer_premium: true,
    observed_at: `2026-0${n}-15`, country: 'FR', venue: `Maison Test ${n}, Paris`, sale_name: `Vente ${n}`, lot_number: String(n),
    url: `https://ventes-test.example/${n}`, external_ref: `maison-test:${n}`, license: 'Vente fictive (tests)', source_title: 'Vente fictive',
  });
  const avant = exporterCotes(FAITS_PUBLICS, options).cotes.length;
  assert.ok(avant > 0, 'le jeu réel porte des cotes depuis le relevé du 2026-11-23');
  const data = exporterCotes([...FAITS_PUBLICS, sale(1), sale(2), sale(3)], options);
  assert.equal(data.cotes.length, avant + 1);
  const cote = data.cotes.find((c) => `${c.vin} ${c.millesime}` === 'Sassicaia 2019');
  assert.ok(cote, 'Sassicaia 2019 (fictif) coté');
  assert.equal(cote.ventes, 3);
  assert.equal(cote.ventesDistinctes, 3);
  assert.equal(cote.detail.length, 3);
  assert.equal(exporterCotes([...FAITS_PUBLICS, sale(1), sale(2), sale(3)], { ...options, date: '2031-01-01' }).cotes.length, 0);
});

test('la date de calcul fixe la fenêtre de 36 mois', () => {
  const later = exporterCotes(FAITS_PUBLICS, { ...options, date: '2031-01-01' });
  assert.equal(later.cotes.length, 0);
  assert.equal(later.prixDeDetail.length, exporterCotes(FAITS_PUBLICS, options).prixDeDetail.length);
});

test('équivalent 75 cl : format ramené à 75 cl, prix marteau majoré du taux de frais publié', () => {
  assert.equal(prix75cl({ kind: 'enchere_frais_inclus', price: 3000, format: 'magnum' }), 1500);
  assert.equal(prix75cl({ kind: 'enchere_marteau', price: 1000, format: 'bouteille', buyer_premium_pct: 25, includes_buyer_premium: false }), 1250);
  assert.equal(prix75cl({ kind: 'prix_marchand', price: 99.9, format: 'bouteille' }), 99.9);
});
