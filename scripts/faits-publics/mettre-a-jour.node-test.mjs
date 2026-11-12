import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { appliquerLegalite, renderSpanishCoverage } from './mettre-a-jour.mjs';
import { couvertureEspagne, venteDistincte } from './ventes-distinctes.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const SCRIPT = join(root, 'scripts/faits-publics/mettre-a-jour.mjs');

const lot = (overrides = {}) => ({
  wine_name: 'Petrus',
  producer: 'Petrus',
  vintage: '2015',
  kind: 'enchere_frais_inclus',
  price: 5000,
  currency: 'USD',
  format: 'bouteille',
  lot_quantity: 1,
  observed_at: '2026-10-20',
  country: 'GB',
  venue: 'Bonhams London',
  sale_name: 'Fine Wine',
  lot_number: '901',
  url: 'https://www.bonhams.com/auction/99999/lot/901/',
  source_title: 'Lot 901',
  evidence: 'Sold for US$5,000 inc. premium',
  notes: 'Prix frais inclus selon la page.',
  ...overrides,
});

/** Lance l'outil en essai (sans --ecrire) sur une collecte ; renvoie son rapport. */
function run(rows, extra = []) {
  const dir = mkdtempSync(join(tmpdir(), 'collecte-'));
  writeFileSync(join(dir, 'lots.json'), JSON.stringify(rows));
  execFileSync(process.execPath, [SCRIPT, '--collecte', dir, '--version', '2026-11-01', '--jour', '2026-11-12', ...extra], { stdio: 'pipe' });
  return JSON.parse(readFileSync(join(dir, 'rapport.json'), 'utf8'));
}

test("l'outil refuse une ligne dont l'hôte n'a pas de fiche de légalité « autorisé »", () => {
  const report = run([
    lot(),
    lot({ url: 'https://www.exemple-maison.com/lot/12', venue: 'Exemple Maison', lot_number: '12' }),
    lot({ url: 'https://www.systembolaget.se/produkt/vin/petrus-1/', kind: 'prix_marchand', venue: 'Systembolaget', lot_number: undefined, sale_name: undefined }),
    lot({ url: 'https://www.decanter.com/wine-news/x/', venue: 'Christie’s London', lot_number: '7' }),
  ]);
  assert.equal(report.ajoutees, 1);
  assert.equal(report.ajouts[0].url, 'https://www.bonhams.com/auction/99999/lot/901/');
  const reasons = report.ecarts.map((e) => `${new URL(e.url).hostname} → ${e.reason}`);
  assert.deepEqual(reasons.sort(), [
    'www.decanter.com → source sans fiche de légalité valide : fiche decanter : à demander',
    'www.exemple-maison.com → source sans fiche de légalité valide : aucune fiche de légalité pour exemple-maison.com',
    'www.systembolaget.se → source sans fiche de légalité valide : fiche systembolaget : refusé',
  ]);
  // Le jeu versionné ne contient déjà que des sites autorisés.
  assert.equal(report.retireesLegalite, 0);
  assert.equal(report.existantesAvant, report.existantes);
  assert.ok(report.espagne && typeof report.espagne.cuveesReferentiel === 'number');
});

test('une fiche « autorisé » de plus de 12 mois ne laisse plus rien entrer', () => {
  const dir = mkdtempSync(join(tmpdir(), 'collecte-'));
  writeFileSync(join(dir, 'lots.json'), JSON.stringify([lot()]));
  execFileSync(process.execPath, [SCRIPT, '--collecte', dir, '--version', '2026-11-01', '--jour', '2027-11-12'], { stdio: 'pipe' });
  const report = JSON.parse(readFileSync(join(dir, 'rapport.json'), 'utf8'));
  assert.equal(report.ajoutees, 0);
  assert.match(report.ecarts[0].reason, /fiche bonhams revue le 2026-11-12, plus de 12 mois/);
  // Les lignes existantes de ces sites seraient retirées à l'écriture.
  assert.equal(report.total, 0);
  assert.equal(report.retireesLegalite, report.existantesAvant);
});

test('appliquerLegalite sépare les lignes et garde le motif', () => {
  const verifier = (url) => (url.includes('ok') ? { ok: true } : { ok: false, motif: 'aucune fiche' });
  const { kept, removed } = appliquerLegalite([{ url: 'https://ok.example/1' }, { url: 'https://ko.example/2' }], '2026-11-12', verifier);
  assert.deepEqual(kept, [{ url: 'https://ok.example/1' }]);
  assert.deepEqual(removed, [{ row: { url: 'https://ko.example/2' }, motif: 'aucune fiche' }]);
});

test('couverture espagnole : ventes distinctes = maison + date + vacation, jamais un prix de détail', () => {
  const referentiel = [
    { name: 'Pingus', producer: 'Dominio de Pingus', country: 'ES' },
    { name: 'Petrus', producer: 'Petrus', country: 'FR' },
  ];
  const sale = (overrides) => ({ wine_name: 'Pingus', producer: 'Dominio de Pingus', vintage: '2015', kind: 'enchere_frais_inclus', venue: 'Maison A', sale_name: 'Vente 1', observed_at: '2026-06-01', ...overrides });
  const rows = [
    sale({ lot_number: '1' }),
    sale({ lot_number: '2' }), // même vacation : une seule vente
    sale({ observed_at: '2026-07-01', sale_name: 'Vente 2' }),
    sale({ kind: 'prix_marchand', venue: 'Monopole', sale_name: undefined }), // prix de détail
    sale({ observed_at: '2022-01-01', sale_name: 'Ancienne' }), // hors 36 mois
    sale({ vintage: '2016', venue: 'Maison B', sale_name: 'Vente 3', observed_at: '2026-08-01' }),
    sale({ wine_name: 'Petrus', producer: 'Petrus', venue: 'Maison C' }),
  ];
  assert.equal(venteDistincte(rows[0]), venteDistincte(rows[1]));
  const es = couvertureEspagne(rows, referentiel, '2026-11-01');
  assert.equal(es.cuveesReferentiel, 1);
  assert.deepEqual(es.cuvees, [['Pingus', 3]]);
  assert.deepEqual(es.couples, []);
  assert.equal(es.lignesVentes, 4);
  assert.match(renderSpanishCoverage(rows, referentiel, '2026-11-01'), /1 cuvée \(Pingus \(3\)\) ; 0 couple vin × millésime \(aucun\)/);
});
