import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { retailSheetKey } from '../../backend/src/market/cote.ts';
import {
  CODE_ARRET,
  CODE_NON_SIGNE,
  CODE_REFUS_VERIFICATION,
  SEUIL_ARRET,
  appliquerLegalite,
  args,
  echantillonVerifie,
  evaluerVerification,
  gabaritVerification,
  remplacementVerification,
  renderSpanishCoverage,
  tirerEchantillon,
  verificationSignee,
} from './mettre-a-jour.mjs';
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
  // Dossiers d'une veille mensuelle (`veille.mjs publier`, listés dans son collecte.json) : un par source
  // (README, hors référentiel, journal des requêtes) et `collecte/` (lignes retenues), jamais de citation.
  const veille = new Map(
    months
      .filter((month) => existsSync(join(base, month, 'collecte.json')))
      .map((month) => [month, new Set([...Object.keys(JSON.parse(readFileSync(join(base, month, 'collecte.json'), 'utf8')).sources ?? {}), 'collecte'])]),
  );
  for (const [month, dossiers] of veille) {
    for (const dossier of dossiers) {
      if (!existsSync(join(base, month, dossier))) continue;
      const fichiers = readdirSync(join(base, month, dossier));
      const attendus = dossier === 'collecte' ? ['retenues.json'] : ['README.md', 'hors-referentiel.json', 'requests.log'];
      assert.deepEqual(fichiers.filter((nom) => !attendus.includes(nom)), [], `${month}/${dossier} : fichiers inattendus`);
      if (dossier === 'collecte') assert.doesNotMatch(readFileSync(join(base, month, dossier, 'retenues.json'), 'utf8'), /"evidence"/, `${month}/collecte : sans citation`);
    }
  }
  // Sous-dossier d'un mois : passage de l'outil hors collecte (retrait de légalité, ex. 2026-11/retrait-waddingtons).
  const nested = months.flatMap((month) =>
    readdirSync(join(base, month), { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && !veille.get(month)?.has(entry.name))
      .map((entry) => `${month}/${entry.name}`),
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

/** Contenu de chaque fichier d'un dossier, sous-dossiers compris (chemin relatif → octets). */
function instantane(dossier) {
  return new Map(
    readdirSync(dossier, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => {
        const chemin = join(entry.parentPath, entry.name);
        return [chemin.slice(dossier.length + 1), readFileSync(chemin, 'base64')];
      }),
  );
}

test('lancé sans aucun argument : bilan dans un dossier temporaire neuf, donnees/collectes et le jeu intacts (#261)', () => {
  const collectes = join(root, 'donnees/collectes');
  const avant = instantane(collectes);
  const jeuAvant = readFileSync(DATA, 'utf8');
  // Exactement la commande du constat : aucun argument.
  const result = spawnSync(process.execPath, [SCRIPT], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  const sortie = result.stdout.match(/^Bilan sans collecte : artefacts dans (.+)$/m)?.[1];
  assert.ok(sortie, result.stdout);
  assert.ok(sortie.startsWith(tmpdir()), sortie);
  assert.match(sortie, /faits-publics-bilan-\d{4}-\d{2}-\d{2}-/);
  for (const name of ['rapport.json', 'rejets.json', 'echantillon.json', 'verification.json', 'durees.json']) assert.ok(existsSync(join(sortie, name)), name);
  assert.equal(JSON.parse(readFileSync(join(sortie, 'rapport.json'), 'utf8')).mode, 'bilan');
  // Aucun fichier de donnees/collectes créé, modifié ou supprimé ; le jeu n'est pas écrit.
  assert.deepEqual(instantane(collectes), avant);
  assert.equal(readFileSync(DATA, 'utf8'), jeuAvant);
  // Deux bilans ne partagent jamais leur dossier (aucun reste d'un passage précédent).
  const second = spawnSync(process.execPath, [SCRIPT, '--version', '2026-11-01', '--jour', '2026-11-12'], { encoding: 'utf8' });
  assert.equal(second.status, 0, second.stderr);
  const secondeSortie = second.stdout.match(/artefacts dans (.+)$/m)?.[1];
  assert.ok(secondeSortie && secondeSortie !== sortie, second.stdout);
  for (const dossier of [sortie, secondeSortie]) rmSync(dossier, { recursive: true, force: true });
});

test('--ecrire sans --collecte exige --sortie : un retrait n’écrit jamais ses artefacts dans un dossier temporaire', () => {
  const base = mkdtempSync(join(tmpdir(), 'retrait-'));
  const jeu = join(base, 'faits-publics.data.ts');
  copyFileSync(DATA, jeu);
  const result = spawnSync(process.execPath, [SCRIPT, '--jeu', jeu, '--version', '2026-11-01', '--jour', '2026-11-12', '--ecrire'], { encoding: 'utf8' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /--ecrire sans --collecte exige --sortie/);
  assert.equal(readFileSync(jeu, 'utf8'), readFileSync(DATA, 'utf8'));
});

test('une vérification « à signer » déjà renseignée n’est jamais remplacée par une autre collecte : refus, rien n’est écrit (#261)', () => {
  const ws = workspace(cinqLots());
  assert.equal(ws.run().status, 0);
  const verification = ws.read('verification.json');
  verification.lignes[0].verdict = 'confirmé';
  verification.lignes[1].note = 'prix relu, frais à confirmer';
  writeFileSync(join(ws.sortie, 'verification.json'), `${JSON.stringify(verification, null, 2)}\n`);
  const avant = instantane(ws.sortie);
  // Autre collecte écrite dans le même dossier : d'autres lots, donc un autre échantillon.
  writeFileSync(join(ws.collecte, 'lots.json'), JSON.stringify(cinqLots().map((row, i) => ({ ...row, lot_number: String(950 + i), url: `https://www.bonhams.com/auction/99999/lot/${950 + i}/` }))));
  const result = ws.run();
  assert.equal(result.status, CODE_REFUS_VERIFICATION);
  assert.match(result.stderr, /verification\.json n'est pas remplacée : 2 ligne\(s\) déjà renseignée\(s\) \(verdict ou note\) seraient perdues/);
  assert.match(result.stderr, /Rien n'est écrit/);
  // Rapport, rejets, échantillon, vérification et durées : octet pour octet.
  assert.deepEqual(instantane(ws.sortie), avant);
});

test('même collecte relancée : les verdicts déjà saisis sont repris, aucun refus', () => {
  const ws = workspace(cinqLots());
  assert.equal(ws.run().status, 0);
  const verification = ws.read('verification.json');
  verification.lignes[0].verdict = 'confirmé';
  writeFileSync(join(ws.sortie, 'verification.json'), JSON.stringify(verification));
  const result = ws.run();
  assert.equal(result.status, 0, result.stderr);
  assert.equal(ws.read('verification.json').lignes[0].verdict, 'confirmé');
});

test('gabarit « à signer » sans aucune saisie : régénéré par une nouvelle collecte (relance du workflow mensuel)', () => {
  const ws = workspace(cinqLots());
  assert.equal(ws.run().status, 0);
  const avant = ws.read('verification.json').lignes.map((l) => l.external_ref);
  writeFileSync(join(ws.collecte, 'lots.json'), JSON.stringify(cinqLots().map((row, i) => ({ ...row, lot_number: String(960 + i), url: `https://www.bonhams.com/auction/99999/lot/${960 + i}/` }))));
  const result = ws.run();
  assert.equal(result.status, 0, result.stderr);
  const apres = ws.read('verification.json');
  assert.equal(apres.statut, 'à signer');
  assert.equal(apres.lignes.length, 5);
  assert.ok(apres.lignes.every((l) => !avant.includes(l.external_ref)));
});

test('une vérification signée n’est jamais remplacée par une autre (--verification) : refus, rien n’est écrit (#261)', () => {
  const ws = workspace(cinqLots());
  assert.equal(ws.run().status, 0);
  const signee = sign(ws, ['confirmé', 'confirmé', 'confirmé', 'confirmé', 'confirmé']);
  const autre = join(ws.base, 'autre-verification.json');
  writeFileSync(autre, JSON.stringify({ ...signee, lignes: signee.lignes.map((l) => ({ ...l, verdict: 'confirmé' })), statut: 'signé', verificateur: 'Autre personne', date: '2026-11-14' }));
  const avant = instantane(ws.sortie);
  const result = ws.run('--verification', autre);
  assert.equal(result.status, CODE_REFUS_VERIFICATION);
  assert.match(result.stderr, /elle est signée \(Vérificatrice indépendante, 2026-11-13\)/);
  assert.deepEqual(instantane(ws.sortie), avant);
  // Sans --verification, la vérification signée en place est relue telle quelle.
  assert.equal(ws.run().status, 0);
  assert.equal(ws.read('verification.json').verificateur, 'Vérificatrice indépendante');
});

test('remplacementVerification : signée identique ou absente acceptée, saisie perdue refusée', () => {
  const ligne = (external_ref, verdict = null, note = null) => ({ external_ref, url: `https://x.example/${external_ref}`, verdict, note });
  const aSigner = (...lignes) => ({ statut: 'à signer', verificateur: null, date: null, lignes });
  const signee = { statut: 'signé', verificateur: 'V', date: '2026-11-13', lignes: [ligne('a', 'confirmé')] };
  assert.equal(remplacementVerification(null, aSigner(ligne('a'))), null);
  assert.equal(remplacementVerification(signee, JSON.parse(JSON.stringify(signee))), null);
  assert.match(remplacementVerification(signee, aSigner(ligne('a'))), /signée \(V, 2026-11-13\)/);
  // Gabarit sans saisie : régénérable.
  assert.equal(remplacementVerification(aSigner(ligne('a'), ligne('b')), aSigner(ligne('c'))), null);
  // Verdict ou note saisis : la ligne doit rester, avec sa saisie.
  assert.match(remplacementVerification(aSigner(ligne('a', 'infirmé'), ligne('b')), aSigner(ligne('b'))), /1 ligne\(s\) déjà renseignée\(s\) \(verdict ou note\) seraient perdues \(a\)$/);
  assert.match(remplacementVerification(aSigner(ligne('a', null, 'à revoir')), aSigner(ligne('a'))), /1 ligne/);
  assert.equal(remplacementVerification(aSigner(ligne('a', 'confirmé')), aSigner(ligne('a', 'confirmé'), ligne('b'))), null);
  // Une version signée tranche : le verdict peut différer, la ligne doit rester.
  assert.equal(remplacementVerification(aSigner(ligne('a', 'confirmé')), { ...signee, lignes: [ligne('a', 'infirmé')] }), null);
  assert.match(remplacementVerification(aSigner(ligne('a', 'confirmé')), { ...signee, lignes: [ligne('b', 'confirmé')] }), /seraient perdues/);
  // Une signature datée d'un jour qui n'existe pas n'est pas une signature…
  assert.equal(verificationSignee({ statut: 'signé', verificateur: 'V', date: '2026-02-30' }), false);
  // … mais elle n'est jamais effacée en silence par un gabarit « à signer ».
  const invalide = { statut: 'signé', verificateur: 'V', date: '2026-11-31', lignes: [ligne('a', 'confirmé')] };
  assert.match(
    remplacementVerification(invalide, gabaritVerification([ligne('a')], invalide, '2026-11-30')),
    /^sa signature saisie mais non valide \(statut « signé », vérificateur « V », date « 2026-11-31 »\) serait effacée/,
  );
  // Nom et date saisis sans signer : repris par le gabarit, aucun refus.
  const enCours = { ...aSigner(ligne('a', 'confirmé')), verificateur: 'V', date: '2026-11-30' };
  const repris = gabaritVerification([ligne('a'), ligne('b')], enCours, '2026-11-30');
  assert.deepEqual([repris.statut, repris.verificateur, repris.date], ['à signer', 'V', '2026-11-30']);
  assert.equal(remplacementVerification(enCours, repris), null);
  assert.match(remplacementVerification(enCours, aSigner(ligne('a', 'confirmé'))), /vérificateur « V », date « 2026-11-30 »\) serait effacée/);
  // Une version signée remplace l'en-tête incomplet.
  assert.equal(remplacementVerification(invalide, { ...signee, date: '2026-11-30' }), null);
});

test('signature datée d’un jour qui n’existe pas : la collecte relancée refuse (code 4) au lieu de l’effacer (#261)', () => {
  const ws = workspace(cinqLots());
  assert.equal(ws.run().status, 0);
  const verification = ws.read('verification.json');
  verification.lignes.forEach((ligne) => (ligne.verdict = 'confirmé'));
  // Lisible comme signée avant #261 (AAAA-MM-JJ) ; le 31 novembre n'existe pas.
  writeFileSync(join(ws.sortie, 'verification.json'), JSON.stringify({ ...verification, statut: 'signé', verificateur: 'Vérificatrice indépendante', date: '2026-11-31' }));
  const avant = instantane(ws.sortie);
  const result = ws.run();
  assert.equal(result.status, CODE_REFUS_VERIFICATION);
  assert.match(result.stderr, /signature saisie mais non valide \(statut « signé », vérificateur « Vérificatrice indépendante », date « 2026-11-31 »\)/);
  assert.deepEqual(instantane(ws.sortie), avant);
});

test('args : --version et --jour exigent une date qui existe ; sans --sortie ni --collecte, aucun dossier choisi', () => {
  const defaut = args([]);
  assert.equal(defaut.sortie, null);
  assert.equal(defaut.verification, null);
  assert.equal(defaut.version, new Date().toISOString().slice(0, 10));
  assert.equal(args(['--collecte', '/tmp/c', '--version', '2026-11-30']).sortie, join(root, 'donnees/collectes/2026-11'));
  assert.equal(args(['--version', '2028-02-29']).version, '2028-02-29');
  assert.throws(() => args(['--version', '2026-02-30']), /--version attend une date AAAA-MM-JJ qui existe \(ce jour n'existe pas\) : « 2026-02-30 »/);
  assert.throws(() => args(['--version', '2027-02-29']), /ce jour n'existe pas/);
  assert.throws(() => args(['--jour', '2026-13-01']), /--jour attend une date/);
  assert.throws(() => args(['--jour', '01/12/2026']), /format attendu AAAA-MM-JJ/);
  assert.throws(() => args(['--version']), /--version attend une date AAAA-MM-JJ qui existe \(format attendu AAAA-MM-JJ\) : aucune valeur/);
  assert.throws(() => args(['--sortie']), /--sortie attend un chemin/);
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

/**
 * Collecte en plusieurs fichiers (`<source>-1.json`, comme `collecter.mjs`), puis
 * rejeu sur `collecte/retenues.json` (comme `veille.mjs publier` et le job
 * `ecrire`) : même dossier de sortie, même copie du jeu.
 */
function workspaceFichiers(fichiers) {
  const base = mkdtempSync(join(tmpdir(), 'collecte-'));
  const collecte = join(base, 'collecte');
  const rejeu = join(base, 'rejeu');
  const sortie = join(base, 'sortie');
  const jeu = join(base, 'faits-publics.data.ts');
  spawnSync('mkdir', ['-p', collecte, rejeu]);
  copyFileSync(DATA, jeu);
  for (const [nom, rows] of Object.entries(fichiers)) writeFileSync(join(collecte, nom), JSON.stringify(rows));
  const options = ['--sortie', sortie, '--jeu', jeu, '--version', '2026-12-01', '--jour', '2026-12-01'];
  const run = (...extra) => spawnSync(process.execPath, [SCRIPT, '--collecte', collecte, ...options, ...extra], { encoding: 'utf8' });
  const read = (name) => JSON.parse(readFileSync(join(sortie, name), 'utf8'));
  // Comme `publierCollecte` : lignes retenues sans citation.
  const publier = () => writeFileSync(join(rejeu, 'retenues.json'), JSON.stringify(read('rapport.json').ajouts.map((ligne) => Object.fromEntries(Object.entries(ligne).filter(([cle]) => cle !== 'evidence')))));
  const rejouer = (...extra) => spawnSync(process.execPath, [SCRIPT, '--collecte', rejeu, ...options, ...extra], { encoding: 'utf8' });
  return { base, collecte, sortie, jeu, run, read, publier, rejouer };
}

/** Deux maisons aux enchères (même nature, fichiers distincts) et un monopole : la situation de la veille 2026-12 (#291). */
const lotsLyon = () =>
  ['2005', '2009', '2010', '2015'].map((vintage, i) =>
    lot({ vintage, venue: "Lyon Enchères (Hôtel des Ventes de Lyon)", sale_name: 'Vins', lot_number: String(40 + i), url: `https://www.lyon-encheres.fr/fr/lot/3864/${7000 + i}`, price: 4000, currency: 'EUR', country: 'FR', evidence: 'Adjugé 4 000 € frais compris' }),
  );
const prixMonopole = (code, overrides = {}) => ({
  wine_name: 'Petrus',
  producer: 'Petrus',
  vintage: '2018',
  kind: 'prix_marchand',
  price: 60000 + Number(code.slice(-2)),
  currency: 'NOK',
  format: 'bouteille',
  lot_quantity: 1,
  observed_at: '2026-12-01',
  country: 'NO',
  venue: 'Vinmonopolet',
  lot_number: code,
  url: `https://www.vinmonopolet.no/Land/Frankrike/Bordeaux/Petrus-2018/p/${code}`,
  source_title: 'Ch. Petrus 2018 - Vinmonopolet',
  evidence: 'Ch. Petrus 2018 Kr 60 000',
  notes: `Prix catalogue TTC du produit ${code} ; disponibilité : Kan bestilles til alle butikker`,
  ...overrides,
});
const veille = () => ({
  'bonhams-1.json': cinqLots().map((row) => ({ ...row, observed_at: '2026-11-20' })),
  'lyon-encheres-1.json': lotsLyon(),
  'vinmonopolet-1.json': ['90000101', '90000102', '90000103', '90000104', '90000105', '90000106'].map((code) => prixMonopole(code)),
});

test('échantillon : tiré par source, le même dans les fichiers de la collecte et dans collecte/retenues.json (#291)', () => {
  const rows = Object.entries(veille()).flatMap(([fichier, list]) => list.map((row, i) => ({ ...row, external_ref: `${fichier}:${i}`, _file: fichier })));
  const parFichier = tirerEchantillon(rows, 8).map((ligne) => ligne.external_ref);
  const fusionnees = tirerEchantillon(rows.map((row) => ({ ...row, _file: 'retenues.json' })), 8).map((ligne) => ligne.external_ref);
  assert.deepEqual(fusionnees, parFichier);
  // Une strate par source et par nature : Bonhams et Lyon Enchères ne se confondent pas.
  assert.ok(parFichier.some((ref) => ref.startsWith('bonhams')) && parFichier.some((ref) => ref.startsWith('lyon')) && parFichier.some((ref) => ref.startsWith('vinmonopolet')));
});

test('rejeu après signature : même échantillon que celui publié, verdicts appliqués aux lignes vérifiées, écriture (#291)', () => {
  const ws = workspaceFichiers(veille());
  let result = ws.run('--echantillon', '8');
  assert.equal(result.status, 0, result.stderr);
  const publie = ws.read('echantillon.json');
  assert.equal(publie.length, 8);
  ws.publier();
  const verdicts = publie.map((_, i) => (i === 0 ? 'infirmé' : 'confirmé'));
  sign(ws, verdicts);
  result = ws.rejouer('--echantillon', '8', '--ecrire');
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(ws.read('echantillon.json'), publie, 'échantillon du rejeu = échantillon publié');
  const report = ws.read('rapport.json');
  assert.deepEqual([report.verification.tirage, report.verification.tirageIdentique, report.verification.lignesAbsentes], ['publié', true, 0]);
  assert.deepEqual([report.verification.echantillon, report.verification.confirmees], [8, 7]);
  assert.equal(report.ajoutees, 14, '15 lignes retenues, l’infirmée retirée');
  const written = readFileSync(ws.jeu, 'utf8');
  assert.ok(!written.includes(publie[0].external_ref), 'ligne infirmée non écrite');
  for (const ligne of publie.slice(1)) assert.ok(written.includes(ligne.external_ref), ligne.external_ref);
});

test('rejeu dont le nouveau tirage différerait : la vérification signée s’applique quand même à l’échantillon qu’elle a relu', () => {
  const ws = workspaceFichiers(veille());
  assert.equal(ws.run('--echantillon', '8').status, 0);
  const publie = ws.read('echantillon.json');
  ws.publier();
  sign(ws, publie.map((_, i) => (i === 1 ? 'non vérifiable' : 'confirmé')));
  // Une ligne non tirée retirée en revue, choisie pour que le tirage du rejeu ne soit plus le même.
  const ajouts = ws.read('rapport.json').ajouts;
  const refs = (lignes) => lignes.map((ligne) => ligne.external_ref).join(',');
  const horsEchantillon = ajouts.find(
    (row) => !publie.some((ligne) => ligne.external_ref === row.external_ref) && refs(tirerEchantillon(ajouts.filter((other) => other !== row), 8)) !== refs(publie),
  );
  assert.ok(horsEchantillon);
  writeFileSync(join(ws.base, 'retirer.txt'), `${horsEchantillon.external_ref}\n`);
  const result = ws.rejouer('--echantillon', '8', '--retirer', join(ws.base, 'retirer.txt'), '--ecrire');
  assert.equal(result.status, 0, result.stderr);
  const report = ws.read('rapport.json');
  assert.deepEqual([report.verification.tirage, report.verification.tirageIdentique], ['publié', false]);
  assert.deepEqual([report.verification.echantillon, report.verification.confirmees, report.verification.arret], [8, 7, false]);
  assert.equal(report.ajoutees, 13);
  assert.ok(!readFileSync(ws.jeu, 'utf8').includes(publie[1].external_ref), 'ligne non vérifiable retirée');
  assert.deepEqual(ws.read('echantillon.json'), publie);
});

test('echantillonVerifie : signée, l’échantillon publié (ou les lignes signées) ; sinon le tirage du passage', () => {
  const tire = [{ external_ref: 'a' }, { external_ref: 'b' }];
  const publie = [{ external_ref: 'a' }, { external_ref: 'c' }];
  const signee = { statut: 'signé', verificateur: 'V', date: '2026-12-01', lignes: [{ external_ref: 'c', url: 'https://x/c', verdict: 'confirmé' }] };
  const ajoutees = [{ external_ref: 'a' }, { external_ref: 'b' }];
  assert.deepEqual(echantillonVerifie({ tire, publie, verification: signee, ajoutees }), { echantillon: publie, tirage: 'publié', identique: false, absentes: ['c'] });
  assert.deepEqual(echantillonVerifie({ tire, publie: null, verification: signee, ajoutees }).echantillon, [{ external_ref: 'c', url: 'https://x/c' }]);
  assert.deepEqual(echantillonVerifie({ tire, publie, verification: { ...signee, statut: 'à signer' }, ajoutees }), { echantillon: tire, tirage: 'nouveau', identique: true, absentes: [] });
});

test('fiche de monopole déjà dans le jeu (lieu + numéro d’article, comme base-fiscale.spec.ts) : jamais une nouvelle ligne (#291)', async () => {
  // Valbuena 5º 2021, Vinmonopolet 4348701 : dans le jeu depuis le relevé du 2026-10-19 (adresse longue, `lot_number` vide).
  const valbuena = (overrides) =>
    prixMonopole('4348701', { wine_name: 'Vega Sicilia Valbuena 5º', producer: 'Vega Sicilia', vintage: '2021', price: 1699.9, url: 'https://www.vinmonopolet.no/p/4348701', source_title: 'Vega Sicilia Valbuena 5° 2021 - Vinmonopolet', ...overrides });
  const ws = workspaceFichiers({
    'vinmonopolet-1.json': [
      valbuena(),
      valbuena({ price: 1799.9 }),
      prixMonopole('90000201'),
      prixMonopole('90000201', { url: 'https://www.vinmonopolet.no/p/90000201', lot_number: undefined }),
      prixMonopole('90000202'),
    ],
  });
  const result = ws.run();
  assert.equal(result.status, 0, result.stderr);
  const rejets = ws.read('rejets.json').collecte;
  assert.ok(rejets.some((e) => /^déjà dans le jeu \(vinmonopolet:2026-10-19:vente:vega-sicilia-valbuena-5:2021:bouteille : même fiche de monopole fiche:vinmonopolet:4348701, même prix\)$/.test(e.reason)));
  assert.ok(rejets.some((e) => /^fiche de monopole déjà dans le jeu \(vinmonopolet:2026-10-19:.*1699\.9 NOK le 2026-10-19, 1799\.9 NOK le 2026-12-01\) : la ligne existante reste telle quelle$/.test(e.reason)));
  assert.ok(rejets.some((e) => e.reason === 'même fiche de monopole que https://www.vinmonopolet.no/Land/Frankrike/Bordeaux/Petrus-2018/p/90000201'));
  const report = ws.read('rapport.json');
  assert.equal(report.ajoutees, 2);
  assert.deepEqual([report.motifs['déjà dans le jeu'], report.motifs['fiche de monopole déjà dans le jeu'], report.motifs['même fiche de monopole que']], [1, 1, 1]);
  // Écrit, le jeu garde une ligne par fiche (même contrôle que base-fiscale.spec.ts).
  ws.publier();
  sign(ws, ws.read('verification.json').lignes.map(() => 'confirmé'));
  assert.equal(ws.rejouer('--ecrire').status, 0);
  const { FAITS_PUBLICS } = await import(pathToFileURL(ws.jeu).href);
  const keys = FAITS_PUBLICS.filter((row) => row.kind === 'prix_marchand').map((row) => retailSheetKey({ id: row.external_ref, sourceId: 'faits-publics', venue: row.venue, url: row.url }));
  assert.deepEqual(keys.filter((key, i) => keys.indexOf(key) !== i), []);
  assert.ok(keys.includes('fiche:vinmonopolet:90000201') && keys.includes('fiche:vinmonopolet:90000202'));
});
