import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { CODE_ARRET, CODE_NON_SIGNE, SEUIL_ARRET, appliquerLegalite, evaluerVerification, gabaritVerification, renderSpanishCoverage, verificationSignee } from './mettre-a-jour.mjs';
import { couvertureEspagne, venteDistincte } from './ventes-distinctes.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const SCRIPT = join(root, 'scripts/faits-publics/mettre-a-jour.mjs');
const DATA = join(root, 'backend/src/market-data/faits-publics.data.ts');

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
/** Cinq lots distincts d'une vente Bonhams (site autorisé). */
const cinqLots = () =>
  ['2010', '2011', '2012', '2014', '2016'].map((vintage, i) => lot({ vintage, lot_number: String(910 + i), url: `https://www.bonhams.com/auction/99999/lot/${910 + i}/` }));

/**
 * Collecte isolée : dossier de collecte, dossier de sortie et copie du module de
 * données dans un répertoire temporaire (le dépôt n'est jamais modifié).
 */
function workspace(rows) {
  const base = mkdtempSync(join(tmpdir(), 'collecte-'));
  const collecte = join(base, 'collecte');
  const sortie = join(base, 'sortie');
  const jeu = join(base, 'faits-publics.data.ts');
  spawnSync('mkdir', ['-p', collecte]);
  copyFileSync(DATA, jeu);
  writeFileSync(join(collecte, 'lots.json'), JSON.stringify(rows));
  const run = (...extra) =>
    spawnSync(process.execPath, [SCRIPT, '--collecte', collecte, '--sortie', sortie, '--jeu', jeu, '--version', '2026-11-01', '--jour', '2026-11-12', ...extra], { encoding: 'utf8' });
  const read = (name) => JSON.parse(readFileSync(join(sortie, name), 'utf8'));
  return { base, collecte, sortie, jeu, run, read };
}

const sign = (ws, verdicts) => {
  const verification = ws.read('verification.json');
  verification.lignes.forEach((ligne, i) => (ligne.verdict = verdicts[i]));
  writeFileSync(join(ws.sortie, 'verification.json'), JSON.stringify({ ...verification, statut: 'signé', verificateur: 'Vérificatrice indépendante', date: '2026-11-13' }));
  return verification;
};

test("l'outil refuse une ligne dont l'hôte n'a pas de fiche de légalité « autorisé »", () => {
  const ws = workspace([
    lot(),
    lot({ url: 'https://www.exemple-maison.com/lot/12', venue: 'Exemple Maison', lot_number: '12' }),
    lot({ url: 'https://www.systembolaget.se/produkt/vin/petrus-1/', kind: 'prix_marchand', venue: 'Systembolaget', lot_number: undefined, sale_name: undefined }),
    lot({ url: 'https://www.decanter.com/wine-news/x/', venue: 'Christie’s London', lot_number: '7' }),
  ]);
  assert.equal(ws.run().status, 0);
  const report = ws.read('rapport.json');
  assert.equal(report.ajoutees, 1);
  assert.equal(report.ajouts[0].url, 'https://www.bonhams.com/auction/99999/lot/901/');
  const reasons = ws.read('rejets.json').collecte.map((e) => `${new URL(e.url).hostname} → ${e.reason}`);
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
  const ws = workspace([lot()]);
  // Fiche bonhams relue par une personne le 2026-11-27 (#263) : 12 mois, jusqu'au 2027-11-26 inclus.
  assert.equal(ws.run('--jour', '2027-11-27').status, 0);
  const report = ws.read('rapport.json');
  assert.equal(report.ajoutees, 0);
  assert.match(ws.read('rejets.json').collecte[0].reason, /fiche bonhams revue le 2026-11-27, plus de 12 mois/);
  // Les lignes existantes de ces sites seraient retirées à l'écriture.
  assert.equal(report.total, 0);
  assert.equal(report.retireesLegalite, report.existantesAvant);
  assert.equal(ws.read('rejets.json').retraitsLegalite.length, report.existantesAvant);
});

test('écrit rapport, rejets, échantillon sans citation, vérification « à signer » et durées dans le dossier du mois', () => {
  const ws = workspace(cinqLots());
  const result = ws.run();
  assert.equal(result.status, 0, result.stderr);
  for (const name of ['rapport.json', 'rejets.json', 'echantillon.json', 'verification.json', 'durees.json']) assert.ok(existsSync(join(ws.sortie, name)), name);
  const echantillon = ws.read('echantillon.json');
  assert.equal(echantillon.length, 5);
  assert.ok(echantillon.every((ligne) => !('evidence_seen_by_collector' in ligne)));
  assert.doesNotMatch(readFileSync(join(ws.sortie, 'echantillon.json'), 'utf8'), /Sold for/);
  // Les citations restent hors du dépôt, avec la collecte.
  assert.match(readFileSync(join(ws.collecte, 'audit.json'), 'utf8'), /Sold for/);
  const verification = ws.read('verification.json');
  assert.equal(verification.statut, 'à signer');
  assert.equal(verification.verificateur, null);
  assert.equal(verification.lignes.length, 5);
  assert.ok(verification.lignes.every((ligne) => ligne.verdict === null));
  const durees = ws.read('durees.json');
  assert.deepEqual(durees.outil.map((d) => d.etape), ['lecture', 'regles-et-legalite', 'dedoublonnage', 'verification', 'ecriture']);
  assert.ok(durees.outil.every((d) => typeof d.ms === 'number' && d.ms >= 0));
  assert.equal(durees.humain.collecteMinutes, null);
  // Un essai n'écrit pas le jeu.
  assert.equal(readFileSync(ws.jeu, 'utf8'), readFileSync(DATA, 'utf8'));
});

test('--ecrire refuse une collecte dont la vérification n’est pas signée', () => {
  const ws = workspace(cinqLots());
  ws.run();
  const result = ws.run('--ecrire');
  assert.equal(result.status, CODE_NON_SIGNE);
  assert.match(result.stderr, /n'est pas signée/);
  assert.equal(readFileSync(ws.jeu, 'utf8'), readFileSync(DATA, 'utf8'));
});

test("seuil d'arrêt : plus de 25 % de l'échantillon non confirmé arrête l'outil, rien n'est écrit", () => {
  const ws = workspace(cinqLots());
  ws.run();
  sign(ws, ['confirmé', 'confirmé', 'confirmé', 'infirmé', 'non vérifiable']);
  const result = ws.run('--ecrire');
  assert.equal(result.status, CODE_ARRET);
  assert.match(result.stderr, /Seuil d'arrêt : 2\/5/);
  assert.equal(readFileSync(ws.jeu, 'utf8'), readFileSync(DATA, 'utf8'));
  const report = ws.read('rapport.json');
  assert.equal(report.verification.arret, true);
  assert.equal(report.verification.taux, 0.4);
  // La vérification signée n'est jamais remplacée par un gabarit.
  assert.equal(ws.read('verification.json').statut, 'signé');
});

test('sous le seuil, les lignes infirmées sont retirées et le reste est écrit', () => {
  const ws = workspace(cinqLots());
  ws.run();
  const verification = sign(ws, ['confirmé', 'confirmé', 'confirmé', 'confirmé', 'infirmé']);
  const result = ws.run('--ecrire');
  assert.equal(result.status, 0, result.stderr);
  const report = ws.read('rapport.json');
  assert.equal(report.ajoutees, 4);
  assert.equal(report.verification.taux, 0.2);
  const written = readFileSync(ws.jeu, 'utf8');
  assert.ok(!written.includes(verification.lignes[4].external_ref));
  for (const ligne of verification.lignes.slice(0, 4)) assert.ok(written.includes(ligne.external_ref), ligne.external_ref);
  assert.ok(ws.read('rejets.json').collecte.some((e) => e.reason === 'retiré après relecture'));
});

test('evaluerVerification : seuil strict de 25 %, lignes absentes ou sans verdict non confirmées', () => {
  const echantillon = ['a', 'b', 'c', 'd'].map((external_ref) => ({ external_ref }));
  const signed = (verdicts) => ({ statut: 'signé', verificateur: 'V', date: '2026-11-13', lignes: verdicts.map((verdict, i) => ({ external_ref: echantillon[i].external_ref, verdict })) });
  assert.equal(SEUIL_ARRET, 0.25);
  const quart = evaluerVerification(echantillon, signed(['confirmé', 'confirmé', 'confirmé', 'infirmé']));
  assert.deepEqual([quart.taux, quart.depasse, quart.aRetirer], [0.25, false, ['d']]);
  const absent = evaluerVerification(echantillon, signed(['confirmé', 'confirmé']));
  assert.deepEqual([absent.taux, absent.depasse, absent.aRetirer], [0.5, true, []]);
  assert.equal(evaluerVerification([], null).depasse, false);
  assert.equal(evaluerVerification(echantillon, signed(['vu', null, null, null])).invalides, 1);
});

test('signature : statut, nom et date requis ; gabarit qui garde les verdicts déjà saisis', () => {
  assert.equal(verificationSignee({ statut: 'signé', verificateur: 'V', date: '2026-11-13' }), true);
  assert.equal(verificationSignee({ statut: 'signé', verificateur: ' ', date: '2026-11-13' }), false);
  assert.equal(verificationSignee({ statut: 'à signer', verificateur: 'V', date: '2026-11-13' }), false);
  assert.equal(verificationSignee(null), false);
  const echantillon = [{ external_ref: 'a', url: 'https://x/a' }, { external_ref: 'b', url: 'https://x/b' }];
  const draft = gabaritVerification(echantillon, { statut: 'à signer', lignes: [{ external_ref: 'a', verdict: 'confirmé', note: 'ok' }] }, '2026-11-01');
  assert.deepEqual(draft.lignes.map((l) => l.verdict), ['confirmé', null]);
  const signed = { statut: 'signé', verificateur: 'V', date: '2026-11-13', lignes: [] };
  assert.equal(gabaritVerification(echantillon, signed, '2026-11-01'), signed);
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

test('chaque dossier versionné de donnees/collectes a ses artefacts, sans citation ni signature inventée', () => {
  const base = join(root, 'donnees/collectes');
  const months = readdirSync(base).filter((name) => /^\d{4}-\d{2}$/.test(name));
  assert.ok(months.includes('2026-11'));
  // Sous-dossier d'un mois : passage de l'outil hors collecte (retrait de légalité, ex. 2026-11/retrait-waddingtons).
  const nested = months.flatMap((month) =>
    readdirSync(join(base, month), { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => `${month}/${entry.name}`),
  );
  assert.ok(nested.includes('2026-11/retrait-waddingtons'));
  for (const month of [...months, ...nested]) {
    const dir = join(base, month);
    for (const name of ['rapport.json', 'rejets.json', 'echantillon.json', 'verification.json', 'durees.json']) assert.ok(existsSync(join(dir, name)), `${month}/${name}`);
    assert.ok(!existsSync(join(dir, 'audit.json')), `${month} : audit.json (citations) ne se versionne pas`);
    assert.ok(JSON.parse(readFileSync(join(dir, 'echantillon.json'), 'utf8')).every((ligne) => !('evidence' in ligne) && !('evidence_seen_by_collector' in ligne)));
    const verification = JSON.parse(readFileSync(join(dir, 'verification.json'), 'utf8'));
    if (verification.statut !== 'à signer') assert.ok(verificationSignee(verification), `${month} : vérification ni à signer ni signée`);
    const report = JSON.parse(readFileSync(join(dir, 'rapport.json'), 'utf8'));
    assert.equal(report.ventesConclues + report.prixDeDetail, report.total);
    assert.ok(JSON.parse(readFileSync(join(dir, 'durees.json'), 'utf8')).outil.length >= 4);
  }
  // 2026-11 : régénéré par l'outil, vérification signée par une personne le 2026-11-27 (#263) : 6 lignes confirmées.
  const novembre = JSON.parse(readFileSync(join(base, '2026-11/verification.json'), 'utf8'));
  assert.deepEqual([novembre.statut, novembre.verificateur, novembre.date], ['signé', 'Paul Bast (paullz57)', '2026-11-27']);
  assert.ok(novembre.lignes.length === 6 && novembre.lignes.every((ligne) => ligne.verdict === 'confirmé'));
  // Retrait de Waddington's (fiche « à demander », revue de #225) : 90 lignes retirées, aucune ajoutée, plus aucune cote.
  const retrait = JSON.parse(readFileSync(join(base, '2026-11/retrait-waddingtons/rapport.json'), 'utf8'));
  assert.deepEqual([retrait.existantesAvant, retrait.retireesLegalite, retrait.ajoutees, retrait.total, retrait.cotes], [257, 90, 0, 167, 0]);
  assert.deepEqual(retrait.motifsLegalite, { 'fiche waddingtons : à demander': 90 });
  const rejets = JSON.parse(readFileSync(join(base, '2026-11/retrait-waddingtons/rejets.json'), 'utf8'));
  assert.equal(rejets.retraitsLegalite.length, 90);
  assert.ok(rejets.retraitsLegalite.every((row) => /^https:\/\/(www\.|wine\.)?waddingtons\.ca\//.test(row.url)));
});

test('bilan sans --collecte ni --sortie : artefacts dans un dossier temporaire, jamais dans donnees/collectes (#261)', () => {
  const base = mkdtempSync(join(tmpdir(), 'bilan-'));
  const jeu = join(base, 'faits-publics.data.ts');
  copyFileSync(DATA, jeu);
  const mois = join(root, 'donnees/collectes/2026-11');
  const avant = readdirSync(mois).filter((name) => name.endsWith('.json')).map((name) => [name, readFileSync(join(mois, name), 'utf8')]);
  const result = spawnSync(process.execPath, [SCRIPT, '--jeu', jeu, '--version', '2026-11-01', '--jour', '2026-11-12'], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  const attendu = join(tmpdir(), 'faits-publics-bilan-2026-11-01');
  assert.match(result.stdout, /Bilan sans collecte : artefacts dans /);
  assert.ok(existsSync(join(attendu, 'rapport.json')), 'rapport dans le dossier temporaire');
  // Le dossier du mois versionné est intact, octet pour octet.
  for (const [name, contenu] of avant) assert.equal(readFileSync(join(mois, name), 'utf8'), contenu, name);
});

test('gabarit « à signer » : un passage sans nouvelle ligne garde les lignes à relire (#261)', () => {
  const precedent = gabaritVerification([{ external_ref: 'a:1', url: 'https://x.example/1' }, { external_ref: 'a:2', url: 'https://x.example/2' }], null, '2026-11-01');
  assert.equal(precedent.lignes.length, 2);
  const apres = gabaritVerification([], precedent, '2026-11-23');
  assert.equal(apres, precedent);
  assert.equal(apres.lignes.length, 2);
  // Avec un nouvel échantillon, les verdicts déjà saisis sont repris, le reste est retiré.
  precedent.lignes[0].verdict = 'confirmé';
  const nouveau = gabaritVerification([{ external_ref: 'a:1', url: 'https://x.example/1' }, { external_ref: 'b:1', url: 'https://x.example/3' }], precedent, '2026-12-01');
  assert.deepEqual(nouveau.lignes.map((l) => [l.external_ref, l.verdict]), [['a:1', 'confirmé'], ['b:1', null]]);
});
