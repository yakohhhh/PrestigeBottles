import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { PHRASE_APPROBATION, brancheDuMois, compterVeille, corpsPr, dossierDuMois, journauxPubliables, moisDeBranche, moisDuReleve, publierCollecte, relecteursCodeowners, releveDuMois, titrePr } from './veille.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const SCRIPT = join(root, 'scripts/faits-publics/veille.mjs');
const workflow = readFileSync(join(root, '.github/workflows/veille-bouteilles.yml'), 'utf8');

const referentiel = [
  { producer: 'Vega Sicilia', name: 'Vega Sicilia Único', country: 'ES', wineType: 'vin_rouge', aliases: [] },
  { producer: 'Petrus', name: 'Petrus', country: 'FR', wineType: 'vin_rouge', aliases: [] },
];
const ajout = (wine, producer, vintage, i, extra = {}) => ({
  wine_name: wine,
  producer,
  vintage,
  kind: 'enchere_frais_inclus',
  price: 1000 + i,
  currency: 'EUR',
  format: 'bouteille',
  lot_quantity: 1,
  observed_at: '2026-11-10',
  country: 'ES',
  venue: 'Maison, Madrid',
  lot_number: String(i),
  url: `https://www.bonhams.com/auction/1/lot/${i}/`,
  external_ref: `maison-madrid:2026-11-10:lot-${i}:${wine.toLowerCase().replace(/[^a-z0-9]+/g, '-')}:${vintage}:bouteille`,
  ...extra,
});
const rapport = {
  version: '2026-11-30',
  mode: 'collecte',
  lignesLues: 120,
  ajoutees: 3,
  ecartees: 117,
  retireesLegalite: 0,
  total: 170,
  ventesConclues: 163,
  prixDeDetail: 7,
  motifs: { 'déjà dans le jeu': 100, 'hors référentiel': 15, '≈ 40 € / 75 cl': 2 },
  compteurs: { lues: { ES: 50, EUR: 80 }, ajoutees: { ES: 2, EUR: 3 }, sousSeuil: 2 },
  cotes: 2,
  nouvellesCotes: [['Vega Sicilia Único 2010', 3, 4], ['Petrus 2015', 3, 3]],
  espagne: { cuveesReferentiel: 26, lignesVentes: 9, cuvees: [['Vega Sicilia Único', 4]], couples: [['Vega Sicilia Único 2010', 3]] },
  verification: { signee: false, echantillon: 3, confirmees: 0, nonConfirmees: 3, taux: 1, seuil: 0.25, arret: false },
  ajouts: [ajout('Vega Sicilia Único', 'Vega Sicilia', '2010', 1, { format: 'magnum', price: 2500.5 }), ajout('Vega Sicilia Único', 'Vega Sicilia', '2010', 2), ajout('Petrus', 'Petrus', '2015', 3, { country: 'GB', currency: 'GBP' })],
};
const echantillon = rapport.ajouts.map((row) => ({ external_ref: row.external_ref, url: row.url, wine: `${row.wine_name} ${row.vintage}`, claim: `${row.kind} ${row.price} ${row.currency} par ${row.format} (lot de 1 au total) le ${row.observed_at}, ${row.venue}`, notes: null }));
const collecte = {
  mois: '2026-11',
  jour: '2026-12-01',
  depuis: '2023-11-30',
  jusqu: '2026-11-30',
  releve: '2026-11-30',
  sources: {
    bonhams: { statut: 'ok', lignes: 100, horsReferentiel: 4, pagesLues: 30, requetes: 31, dureeMs: 95_000, erreurs: [] },
    auctionet: { statut: 'échec', lignes: 0, horsReferentiel: 0, pagesLues: 2, requetes: 3, dureeMs: 8_000, erreurs: ['HTTP 503 après 2 nouvelles tentatives : https://auctionet.com/x'] },
  },
  ignorees: { millon: 'millon.com : fiche millon : à demander' },
  totaux: { sources: 2, reussies: 1, echouees: 1, ignorees: 1, lignes: 100, horsReferentiel: 4, requetes: 34, dureeMs: 103_000 },
};

test('mois, branche, dossier, relevé : AAAA-MM contrôlé, jamais une valeur libre', () => {
  assert.equal(moisDuReleve('2026-12'), '2026-12');
  assert.equal(moisDuReleve('', new Date('2026-11-30T23:30:00Z')), '2026-11');
  for (const bad of ['2026-13', '2026-1', '26-11', '2026-11; rm -rf /', '$(id)']) assert.throws(() => moisDuReleve(bad), /Mois invalide/);
  assert.equal(brancheDuMois('2026-12'), 'donnees/veille-2026-12');
  assert.equal(dossierDuMois('2026-12'), 'donnees/collectes/2026-12');
  assert.equal(releveDuMois('2026-11', '2026-12-01'), '2026-11-30');
  assert.equal(releveDuMois('2026-11', '2026-11-23'), '2026-11-23');
  assert.equal(moisDeBranche('donnees/veille-2026-12'), '2026-12');
  assert.equal(moisDeBranche('refs/heads/donnees/veille-2026-12'), '2026-12');
  assert.throws(() => moisDeBranche('donnees/faits-publics-2026-12'), /Branche de veille attendue/);
  assert.throws(() => moisDeBranche('donnees/veille-2026-13'), /Mois invalide/);
});

test('titre de la PR : nombre de ventes et de ventes espagnoles', () => {
  assert.deepEqual(compterVeille(rapport, referentiel), { ajoutees: 3, espagnoles: 2, nouvellesCotes: 2, nouvellesCotesEspagnoles: 1 });
  assert.equal(titrePr('2026-11', rapport, referentiel), '[DONNÉES] Veille bouteilles 2026-11 : validez-vous ces 3 ventes (dont 2 espagnoles) ?');
  assert.equal(titrePr('2026-11', { ...rapport, ajoutees: 1, ajouts: rapport.ajouts.slice(2) }, referentiel), '[DONNÉES] Veille bouteilles 2026-11 : validez-vous ces 1 vente (dont 0 espagnole) ?');
  assert.equal(titrePr('2026-11', { ...rapport, ajoutees: 0, ajouts: [] }, referentiel), '[DONNÉES] Veille bouteilles 2026-11 : aucune nouvelle vente, rapport à relire');
});

test('corps de la PR : résumé, sources, échantillon, checklist, règles et phrase d’approbation', () => {
  const corps = corpsPr('2026-11', rapport, collecte, echantillon, referentiel);
  for (const attendu of [
    '## Veille bouteilles 2026-11',
    '| Lignes lues | 120 |',
    '| Lignes ajoutées (à valider) | **3** |',
    "| dont vins d'Espagne | 2 |",
    '| dont vendues en Espagne / en euros | 2 / 3 |',
    '| Lignes écartées | 117 |',
    '| Cotes publiées | 2, dont 2 nouvelles (1 espagnole) |',
    '| Sources / requêtes HTTP | 2 / 34 |',
    '| Durée de la collecte | 2 min |',
    "Motifs d'écart : déjà dans le jeu (100) ; hors référentiel (15) ; ≈ 40 € / 75 cl (2).",
    'Nouvelles cotes (vin millésime (ventes distinctes)) : Vega Sicilia Único 2010 (3), Petrus 2015 (3).',
    'Couverture espagnole (3 ventes distinctes sur 36 mois) : 1 cuvée sur 26 au référentiel (Vega Sicilia Único (4)) ; 1 couple vin × millésime (Vega Sicilia Único 2010 (3)).',
    '| `bonhams` | ok | 100 | 4 | 30 | 31 | 2 min |',
    '| `auctionet` | échec : HTTP 503 après 2 nouvelles tentatives : https://auctionet.com/x | 0 | 0 | 2 | 3 | 8 s |',
    'Sources ignorées le 2026-12-01 : `millon` (millon.com : fiche millon : à demander).',
    '### Échantillon à vérifier (3 lignes)',
    '| 1 | Vega Sicilia Único | 2010 | 2 500,5 EUR / magnum | https://www.bonhams.com/auction/1/lot/1/ |',
    '| 3 | Petrus | 2015 | 1 003 GBP | https://www.bonhams.com/auction/1/lot/3/ |',
    '### Validation',
    '- [ ] **Relire l\'échantillon**',
    'donnees/collectes/2026-11/verification.json',
    '- [ ] **Signer**',
    'statut: "signé"',
    'donnees/collectes/2026-11/collecte/',
    '--ecrire',
    '25 %',
    'code 3',
    'hors-referentiel.json',
    '- [ ] **Approuver**',
    '### Règles',
    '**3 ventes distinctes**',
    'provisoires jusqu\'au 2026-12-31** (#263)',
    PHRASE_APPROBATION,
  ]) {
    assert.ok(corps.includes(attendu), attendu);
  }
  assert.ok((corps.match(/^- \[ \]/gm) ?? []).length >= 5);
  assert.ok(!corps.includes('Sold for'), 'aucune citation dans la PR');
  const vide = corpsPr('2026-11', { ...rapport, ajoutees: 0, ajouts: [], nouvellesCotes: [], motifs: {} }, { ...collecte, sources: {}, ignorees: {} }, [], referentiel);
  assert.ok(vide.includes("pas d'échantillon"));
  assert.ok(vide.includes('aucune source lancée'));
  assert.ok(vide.includes("Motifs d'écart : aucun."));
  assert.ok(vide.includes(PHRASE_APPROBATION));
});

test('échantillon sans ligne ajoutée correspondante : vin, millésime et prix lus dans la revendication', () => {
  const corps = corpsPr('2026-11', { ...rapport, ajouts: [] }, collecte, echantillon, referentiel);
  assert.ok(corps.includes('| 2 | Vega Sicilia Único | 2010 | 1 002 EUR | https://www.bonhams.com/auction/1/lot/2/ |'));
});

test('relecteurs CODEOWNERS : propriétaires de /donnees/, logins seuls', () => {
  const texte = '# commentaire\n* @a @b @c\n/donnees/ @a @org/equipe @b\n/docs/ @c\n';
  assert.deepEqual(relecteursCodeowners(texte), ['a', 'b']);
  assert.deepEqual(relecteursCodeowners(texte, '/docs/'), ['c']);
  assert.deepEqual(relecteursCodeowners(texte, '/inconnu/'), []);
  const reels = relecteursCodeowners(readFileSync(join(root, '.github/CODEOWNERS'), 'utf8'));
  assert.ok(reels.length >= 2);
});

test('CLI : commandes du workflow (dont statut-verification lu avec node, jamais avec un outil shell)', () => {
  const run = (...args) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' });
  assert.equal(run('branche', '2026-12').stdout.trim(), 'donnees/veille-2026-12');
  assert.equal(run('releve', '2026-11', '2026-12-01').stdout.trim(), '2026-11-30');
  assert.equal(run('mois-de-branche', 'refs/heads/donnees/veille-2026-11').stdout.trim(), '2026-11');
  const dossier = mkdtempSync(join(tmpdir(), 'veille-'));
  writeFileSync(join(dossier, 'rapport.json'), JSON.stringify(rapport));
  writeFileSync(join(dossier, 'collecte.json'), JSON.stringify(collecte));
  writeFileSync(join(dossier, 'echantillon.json'), JSON.stringify(echantillon));
  const titre = run('titre-pr', '2026-11', join(dossier, 'rapport.json'));
  assert.equal(titre.status, 0, titre.stderr);
  // Référentiel réel : Vega Sicilia Único et Petrus y figurent.
  assert.equal(titre.stdout.trim(), '[DONNÉES] Veille bouteilles 2026-11 : validez-vous ces 3 ventes (dont 2 espagnoles) ?');
  const corps = run('corps-pr', '2026-11', join(dossier, 'rapport.json'), join(dossier, 'collecte.json'));
  assert.equal(corps.status, 0, corps.stderr);
  assert.ok(corps.stdout.includes('### Échantillon à vérifier (3 lignes)'));
  writeFileSync(join(dossier, 'v1.json'), JSON.stringify({ statut: 'signé', verificateur: 'Relectrice', date: '2026-12-03', lignes: [] }));
  writeFileSync(join(dossier, 'v2.json'), JSON.stringify({ statut: 'signé', verificateur: null, date: null, lignes: [] }));
  assert.equal(run('statut-verification', join(dossier, 'v1.json')).stdout.trim(), 'signé');
  assert.equal(run('statut-verification', join(dossier, 'v2.json')).stdout.trim(), 'à signer');
  assert.equal(run('releve-collecte', join(dossier, 'collecte.json')).stdout.trim(), '2026-11-30');
  writeFileSync(join(dossier, 'sans-releve.json'), '{}');
  assert.equal(run('releve-collecte', join(dossier, 'sans-releve.json')).status, 1);
  const relecteurs = run('relecteurs');
  assert.equal(relecteurs.status, 0);
  assert.match(relecteurs.stdout.trim(), /^[\w-]+(,[\w-]+)+$/);
  assert.equal(run('inconnu').status, 1);
  assert.equal(run('branche', '2026-13').status, 1);
});

test('publier : lignes retenues sans citation dans collecte/, README, hors référentiel et journal par source, jamais audit.json', () => {
  const base = mkdtempSync(join(tmpdir(), 'veille-publier-'));
  const collecteDir = join(base, 'collecte');
  const dossier = join(base, 'donnees', 'collectes', '2026-11');
  mkdirSync(join(collecteDir, 'bonhams'), { recursive: true });
  mkdirSync(join(dossier, 'ancien'), { recursive: true });
  mkdirSync(join(dossier, 'bonhams'), { recursive: true });
  mkdirSync(join(dossier, 'collecte'), { recursive: true });
  writeFileSync(join(dossier, 'ancien', 'README.md'), 'sous-dossier manuel, conservé');
  writeFileSync(join(dossier, 'bonhams', 'perime.txt'), 'remplacé');
  writeFileSync(join(dossier, 'collecte', 'bonhams-9.json'), '[]');
  writeFileSync(join(dossier, 'rapport.json'), JSON.stringify({ ajouts: [{ external_ref: 'b:1', wine_name: 'Petrus', evidence: 'Sold for 1 000', notes: 'frais inclus' }] }));
  writeFileSync(join(collecteDir, 'collecte.json'), JSON.stringify({ ...collecte, sources: { bonhams: { ...collecte.sources.bonhams, fichiers: ['bonhams-1.json', 'bonhams-2.json'] } } }));
  writeFileSync(join(collecteDir, 'bonhams-1.json'), '[{"evidence":"Sold for"}]');
  writeFileSync(join(collecteDir, 'bonhams-2.json'), '[]');
  writeFileSync(join(collecteDir, 'audit.json'), '[{"evidence":"Sold for"}]');
  writeFileSync(join(collecteDir, 'bonhams', 'README.md'), '# Veille');
  writeFileSync(join(collecteDir, 'bonhams', 'hors-referentiel.json'), '[]');
  writeFileSync(join(collecteDir, 'bonhams', 'requests.log'), 'ligne');
  const copies = publierCollecte(collecteDir, dossier);
  assert.deepEqual(copies, ['bonhams/README.md', 'bonhams/hors-referentiel.json', 'bonhams/requests.log', 'collecte.json', 'collecte/retenues.json']);
  assert.ok(!existsSync(join(dossier, 'collecte', 'audit.json')));
  assert.ok(!existsSync(join(dossier, 'collecte', 'bonhams-1.json')), 'la collecte brute avec citations reste hors du dépôt');
  const retenues = JSON.parse(readFileSync(join(dossier, 'collecte', 'retenues.json'), 'utf8'));
  assert.deepEqual(retenues, [{ external_ref: 'b:1', wine_name: 'Petrus', notes: 'frais inclus' }], 'lignes retenues sans evidence');
  assert.ok(!existsSync(join(dossier, 'collecte', 'bonhams-9.json')), 'ancienne collecte brute remplacée');
  assert.ok(!existsSync(join(dossier, 'bonhams', 'perime.txt')), 'dossier de source remplacé');
  assert.ok(existsSync(join(dossier, 'ancien', 'README.md')), 'sous-dossier manuel conservé');
  assert.ok(existsSync(join(dossier, 'rapport.json')));
  writeFileSync(join(collecteDir, 'collecte.json'), JSON.stringify({ sources: { bonhams: { fichiers: ['audit.json'] } } }));
  assert.throws(() => publierCollecte(collecteDir, dossier), /fichier de collecte inattendu/);
  writeFileSync(join(collecteDir, 'collecte.json'), JSON.stringify({ sources: { '../x': { fichiers: [] } } }));
  assert.throws(() => publierCollecte(collecteDir, dossier), /identifiant de source invalide/);
});

test('journaux requests.log : publiés seulement au format du client (date, hôte, chemin sans paramètre, statut, ms), jamais un secret', () => {
  const dossier = mkdtempSync(join(tmpdir(), 'veille-journaux-'));
  for (const id of ['auctionet', 'vinmonopolet', 'bonhams']) mkdirSync(join(dossier, id), { recursive: true });
  // Lignes réelles du client (`consigner` de collecteurs/http.mjs) : paramètres d'URL retirés.
  writeFileSync(join(dossier, 'auctionet', 'requests.log'), '2026-12-01T02:31:04.512Z\tauctionet.com\t/robots.txt\t200\t182\n2026-12-01T02:31:06.701Z\tauctionet.com\t/en/search/170-wine-port-spirits\t200\t911\n');
  writeFileSync(join(dossier, 'vinmonopolet', 'requests.log'), '2026-12-01T02:40:00.000Z\twww.vinmonopolet.no\t/vmpws/v2/vmp/products/search\terreur\t30001\n');
  assert.deepEqual(journauxPubliables(dossier), [join(dossier, 'auctionet', 'requests.log'), join(dossier, 'vinmonopolet', 'requests.log')]);
  writeFileSync(join(dossier, 'bonhams', 'requests.log'), '2026-12-01T02:41:00.000Z\tbonhams.com\t/results/?sessionid=abc\t200\t12\n');
  assert.throws(() => journauxPubliables(dossier), /bonhams\/requests\.log, ligne 1 : format inattendu/);
  writeFileSync(join(dossier, 'bonhams', 'requests.log'), '2026-12-01T02:41:00.000Z\tbonhams.com\t/api/token/abc\t200\t12\n');
  assert.throws(() => journauxPubliables(dossier), /donnée sensible/);
  // Un paramètre d'URL, même anodin, n'est pas le format du client (qui n'écrit que le chemin).
  writeFileSync(join(dossier, 'bonhams', 'requests.log'), '2026-12-01T02:41:00.000Z\tbonhams.com\t/results/?page=2\t200\t12\n');
  assert.throws(() => journauxPubliables(dossier), /bonhams\/requests\.log, ligne 1 : format inattendu/);
  assert.deepEqual(journauxPubliables(join(dossier, 'absent')), []);
  // Commande du job collecter : code 1 sur un journal non conforme (avertissement, aucun journal publié),
  // sinon un chemin par ligne, ajouté avec `git add -f` (requests.log est ignoré par .gitignore).
  const cli = () => spawnSync(process.execPath, [SCRIPT, 'journaux', dossier], { encoding: 'utf8' });
  assert.equal(cli().status, 1);
  writeFileSync(join(dossier, 'bonhams', 'requests.log'), '2026-12-01T02:41:00.000Z\tbonhams.com\t/auctions/results/\t403\t12\n');
  const publies = cli();
  assert.equal(publies.status, 0, publies.stderr);
  assert.deepEqual(publies.stdout.trim().split('\n'), ['auctionet', 'bonhams', 'vinmonopolet'].map((id) => join(dossier, id, 'requests.log')));
  assert.match(workflow, /if journaux="\$\(node scripts\/faits-publics\/veille\.mjs journaux "\$\{DOSSIER\}"\)"; then/);
  assert.match(workflow, /git add -f -- "\$\{journal\}"/);
});

test('le workflow collecte le 1er du mois et à la demande, et écrit sur poussée d’une vérification', () => {
  assert.match(workflow, /^on:\n {2}schedule:\n {4}- cron: '\d+ \d+ 1 \* \*'/m);
  assert.match(workflow, /^ {2}workflow_dispatch:/m);
  assert.match(workflow, /^ {2}push:\n {4}branches:\n {6}- 'donnees\/veille-\*'\n {4}paths:\n {6}- 'donnees\/collectes\/\*\/verification\.json'/m);
  assert.match(workflow, /^ {2}collecter:\n/m);
  assert.match(workflow, /^ {2}ecrire:\n/m);
});

test('actions épinglées par SHA, permissions minimales, identifiants non persistés', () => {
  const uses = [...workflow.matchAll(/uses: (\S+)/g)].map((m) => m[1]);
  assert.ok(uses.length >= 4);
  for (const action of uses) assert.match(action, /^[\w.-]+\/[\w.-]+@[0-9a-f]{40}$/, action);
  assert.match(workflow, /^permissions:\n {2}contents: read\n/m);
  for (const jobPermissions of workflow.matchAll(/^ {4}permissions:\n((?: {6}[\w-]+: \w+.*\n)+)/gm)) {
    const granted = [...jobPermissions[1].matchAll(/ {6}([\w-]+): (\w+)/g)].map((m) => `${m[1]}: ${m[2]}`).sort();
    assert.deepEqual(granted, ['contents: write', 'pull-requests: write']);
  }
  assert.equal([...workflow.matchAll(/^ {4}permissions:/gm)].length, 2);
  assert.equal([...workflow.matchAll(/persist-credentials: false/g)].length, 2);
  assert.match(workflow, /npm ci --ignore-scripts/);
});

test('jeton de la GitHub App : créé juste avant la poussée, droits limités, poussée du robot sans effet sur « ecrire » (#276)', () => {
  const [collecter, ecrire] = workflow.split(/^ {2}ecrire:\n/m);
  for (const [job, avant, apres] of [
    [collecter, 'veille.mjs publier', 'git push "https'],
    [ecrire, 'npm run test:automation', 'git push "https'],
  ]) {
    const jeton = job.indexOf('uses: actions/create-github-app-token@');
    // Valable une heure : jamais créé avant la collecte (jusqu'à 3 h) ni avant les tests.
    assert.ok(jeton > job.indexOf(avant) && jeton < job.indexOf(apres), avant);
    const etape = job.slice(jeton, job.indexOf('- name:', jeton));
    assert.deepEqual([...etape.matchAll(/permission-([\w-]+): (\w+)/g)].map((m) => `${m[1]}: ${m[2]}`), ['contents: write', 'pull-requests: write']);
    for (const etapePoussee of job.split('- name:').filter((e) => /git push "https|gh pr create/.test(e))) {
      assert.match(etapePoussee, /GH_TOKEN: \$\{\{ steps\.app\.outputs\.token \|\| github\.token \}\}/);
    }
  }
  assert.match(ecrire, /^ {4}if: github\.event_name == 'push' && !endsWith\(github\.actor, '\[bot\]'\)$/m);
  // Une poussée du robot ne prend pas la place d'une vérification signée en attente.
  assert.match(workflow, /^ {2}group: veille-bouteilles\$\{\{ github\.event_name == 'push' && endsWith\(github\.actor, '\[bot\]'\) && format\('-\{0\}', github\.run_id\) \|\| '' \}\}$/m);
  assert.doesNotMatch(workflow, /^\s+[A-Z_]+: \$\{\{ secrets\.\w+ \}\}/m, 'la clé ne passe jamais par l’environnement');
});

test('aucune fusion ni poussée sur la branche par défaut, aucune citation versionnée, entrées passées par l’environnement', () => {
  for (const forbidden of [/gh pr merge/, /--auto\b/, /auto-merge/i, /git merge/, /refs\/heads\/main/, /git push[^\n]*\bmain\b/, /git add -A/, /git add \./]) assert.doesNotMatch(workflow, forbidden);
  assert.match(workflow, /refs\/heads\/\$\{BRANCHE\}/);
  assert.match(workflow, /rm -f[^\n]*audit\.json/);
  assert.match(workflow, /test ! -e "\$\{DOSSIER\}\/collecte\/audit\.json"/);
  // Une entrée utilisateur n'est jamais interpolée dans un script shell : seulement via l'environnement.
  const runs = workflow.split('\n').filter((line) => !/^\s+[A-Z_]+: \$\{\{/.test(line) && !/^\s+ref: /.test(line));
  assert.ok(runs.every((line) => !/\$\{\{\s*(inputs|github\.event\.|github\.head_ref|github\.ref)/.test(line)), 'interpolation directe dans un script');
});

test('CODEOWNERS : les chemins de données et le workflow de veille exigent un responsable des données', () => {
  const lines = readFileSync(join(root, '.github/CODEOWNERS'), 'utf8').split('\n').filter((line) => line.trim() && !line.startsWith('#'));
  const owners = (pattern) => lines.filter((line) => line.split(/\s+/)[0] === pattern).at(-1)?.split(/\s+/).slice(1) ?? [];
  const everyone = new Set(owners('*'));
  assert.ok(everyone.size > 0);
  for (const path of ['/donnees/', '/backend/src/market-data/faits-publics.data.ts', '/backend/src/market-data/referentiel.data.ts', '/backend/src/market-data/legalite/', '/supabase/seed/', '/scripts/faits-publics/', '/docs/donnees-faits-publics.md', '/.github/workflows/veille-bouteilles.yml']) {
    const data = owners(path);
    assert.ok(data.length >= 2, path);
    assert.ok(data.every((owner) => everyone.has(owner)), `${path} : propriétaire inconnu`);
    assert.ok(data.length < everyone.size, `${path} : la règle doit restreindre l'approbation`);
  }
});
