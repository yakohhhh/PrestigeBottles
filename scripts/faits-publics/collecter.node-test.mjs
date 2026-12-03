import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { LIGNES_PAR_FICHIER, args, decouper, executer, listerCollecteurs, renderReadme } from './collecter.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const SCRIPT = join(root, 'scripts/faits-publics/collecter.mjs');

const ligne = (i, url = `https://www.bonhams.com/auction/1/lot/${i}/`) => ({
  wine_name: 'Petrus',
  producer: 'Petrus',
  vintage: '2015',
  kind: 'enchere_frais_inclus',
  price: 5000 + i,
  currency: 'USD',
  format: 'bouteille',
  lot_quantity: 1,
  observed_at: '2026-10-20',
  country: 'GB',
  venue: 'Bonhams London',
  sale_name: 'Fine Wine',
  lot_number: String(i),
  url,
  source_title: `Lot ${i}`,
  evidence: 'Sold for US$5,000 inc. premium',
});

/** Dossier de collecteurs factices : un bon, un qui lit le réseau, un cassé, un non autorisé, un faux fichier. */
function collecteursFactices() {
  const dossier = mkdtempSync(join(tmpdir(), 'collecteurs-'));
  const commun = JSON.stringify(ligne(0));
  writeFileSync(
    join(dossier, 'bon.mjs'),
    `export const source = { id: 'bon', fiche: 'bonhams', hotes: ['bonhams.com'], nature: 'enchères', license: 'test' };
export async function collecter({ depuis, jusqu, referentiel, log }) {
  log(\`fenêtre \${depuis} → \${jusqu}, \${referentiel.length} vins\`);
  const modele = ${commun};
  const lignes = Array.from({ length: 450 }, (_, i) => ({ ...modele, lot_number: String(i + 1), url: \`https://www.bonhams.com/auction/1/lot/\${i + 1}/\` }));
  lignes.push({ ...modele, url: 'https://www.millon.com/lot/1' });
  return { lignes, horsReferentiel: [{ ...modele, producer_publie: 'Bodega X', appellation_publiee: 'Rioja' }], pagesLues: 3, notes: ['vente du 2026-10-20 lue en entier'] };
}
`,
  );
  writeFileSync(
    join(dossier, 'reseau.mjs'),
    `export const source = { id: 'reseau', fiche: 'bonhams', hotes: ['bonhams.com'], nature: 'enchères', license: 'test' };
export async function collecter({ http }) {
  const page = await http.get('https://www.bonhams.com/auction/1/lot/1/');
  return { lignes: page.texte.includes('Sold') ? [${commun}] : [], horsReferentiel: [], pagesLues: 1, notes: [] };
}
`,
  );
  writeFileSync(
    join(dossier, 'casse.mjs'),
    `import { ErreurCollecte } from '${join(root, 'scripts/faits-publics/collecteurs/commun.mjs')}';
export const source = { id: 'casse', fiche: 'bonhams', hotes: ['bonhams.com'], nature: 'enchères', license: 'test' };
export async function collecter() { throw new ErreurCollecte('page de résultats sans mention « vendu »'); }
`,
  );
  writeFileSync(
    join(dossier, 'nonauto.mjs'),
    `export const source = { id: 'nonauto', fiche: 'millon', hotes: ['millon.com'], nature: 'enchères', license: 'test' };
export async function collecter() { return { lignes: [${commun}], horsReferentiel: [], pagesLues: 1, notes: [] }; }
`,
  );
  writeFileSync(join(dossier, 'commun.mjs'), 'export const x = 1;\n');
  writeFileSync(join(dossier, 'bon.node-test.mjs'), '');
  mkdirSync(join(dossier, '__fixtures__'));
  return dossier;
}

const verifier = (url, jour) => {
  const hote = new URL(url).hostname.replace(/^www\./, '');
  if (hote === 'bonhams.com') return jour <= '2026-12-31' ? { ok: true } : { ok: false, motif: 'fiche bonhams provisoire' };
  return { ok: false, motif: `fiche ${hote} : à demander` };
};
const referentiel = [{ producer: 'Petrus', name: 'Petrus', country: 'FR', wineType: 'vin_rouge', aliases: [] }];

test('args : défauts et validation', () => {
  const today = new Date().toISOString().slice(0, 10);
  const defaut = args([]);
  assert.equal(defaut.mois, today.slice(0, 7));
  assert.equal(defaut.jour, today);
  assert.equal(defaut.maxRequetes, 400);
  assert.equal(defaut.sources, null);
  assert.equal(defaut.collecteurs, join(root, 'scripts/faits-publics/collecteurs'));
  const explicite = args(['--mois', '2026-11', '--sources', 'bonhams, vinmonopolet', '--max-requetes', '50', '--jour', '2026-12-01', '--sortie', '/tmp/x']);
  assert.deepEqual(explicite.sources, ['bonhams', 'vinmonopolet']);
  assert.equal(explicite.maxRequetes, 50);
  assert.equal(explicite.sortie, '/tmp/x');
  assert.throws(() => args(['--mois', '2026-13']), /AAAA-MM/);
  assert.throws(() => args(['--max-requetes', '0']), /entier positif/);
  assert.throws(() => args(['--sources', 'bon;rm -rf']), /a-z0-9-/);
  assert.throws(() => args(['--inconnu']), /Argument inconnu/);
});

test('listerCollecteurs et decouper', () => {
  const dossier = collecteursFactices();
  assert.deepEqual(listerCollecteurs(dossier), ['bon', 'casse', 'nonauto', 'reseau']);
  assert.deepEqual(listerCollecteurs(join(dossier, 'absent')), []);
  assert.deepEqual(decouper([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
  assert.deepEqual(decouper([]), []);
  assert.equal(LIGNES_PAR_FICHIER, 400);
});

test('executer : chaque source écrit ses fichiers, une source qui échoue n’arrête pas les autres, une source non autorisée est ignorée', async () => {
  const dossier = collecteursFactices();
  const sortie = mkdtempSync(join(tmpdir(), 'collecte-'));
  const journal = [];
  const appels = [];
  const fetchImpl = async (url) => {
    appels.push(url);
    return new Response(url.endsWith('robots.txt') ? 'User-agent: *\nDisallow: /search' : '<p>Sold for US$5,000</p>', { status: 200 });
  };
  const resume = await executer({ mois: '2026-11', jour: '2026-12-01', maxRequetes: 10, sources: null, collecteurs: dossier, sortie, verifier, referentiel, fetchImpl, dormir: async () => {}, log: (m) => journal.push(m) });

  assert.deepEqual(Object.keys(resume.sources), ['bon', 'casse', 'reseau']);
  assert.deepEqual(resume.ignorees, { nonauto: 'millon.com : fiche millon.com : à demander' });
  assert.equal(resume.releve, '2026-11-30');
  assert.deepEqual([resume.depuis, resume.jusqu], ['2023-11-30', '2026-11-30']);
  assert.equal(resume.totaux.reussies, 2);
  assert.equal(resume.totaux.echouees, 1);
  assert.equal(resume.totaux.lignes, 451);
  assert.equal(resume.totaux.requetes, 2);

  // bon : 450 lignes gardées en deux fichiers de 400 au plus, la ligne d'un hôte non déclaré écartée.
  const bon = resume.sources.bon;
  assert.equal(bon.statut, 'ok');
  assert.equal(bon.lignes, 450);
  assert.equal(bon.horsReferentiel, 1);
  assert.equal(bon.pagesLues, 3);
  assert.deepEqual(bon.fichiers, ['bon-1.json', 'bon-2.json']);
  assert.equal(JSON.parse(readFileSync(join(sortie, 'bon-1.json'), 'utf8')).length, 400);
  assert.equal(JSON.parse(readFileSync(join(sortie, 'bon-2.json'), 'utf8')).length, 50);
  const hors = JSON.parse(readFileSync(join(sortie, 'bon/hors-referentiel.json'), 'utf8'));
  assert.equal(hors[0].producer_publie, 'Bodega X');
  assert.ok(!('evidence' in hors[0]), 'hors-referentiel.json est versionné : aucune citation');
  assert.ok(bon.erreurs.some((e) => /hors des hôtes déclarés : https:\/\/www\.millon\.com\/lot\/1/.test(e)));
  const readme = readFileSync(join(sortie, 'bon/README.md'), 'utf8');
  for (const attendu of ['# Veille 2026-11 — bon', '| Pages lues | 3 |', '| Lignes au référentiel | 450 |', 'vente du 2026-10-20 lue en entier', '`bon-1.json`, `bon-2.json`', '2023-11-30 au 2026-11-30']) assert.ok(readme.includes(attendu), attendu);
  assert.ok(journal.some((m) => m === '[bon] fenêtre 2023-11-30 → 2026-11-30, 1 vins'));

  // reseau : passe par le client http du runner (robots.txt puis page), journal écrit.
  assert.deepEqual(appels, ['https://www.bonhams.com/robots.txt', 'https://www.bonhams.com/auction/1/lot/1/']);
  assert.equal(resume.sources.reseau.requetes, 2);
  assert.equal(resume.sources.reseau.lignes, 1);
  assert.match(readFileSync(join(sortie, 'reseau/requests.log'), 'utf8'), /\tbonhams\.com\t\/auction\/1\/lot\/1\/\t200\t/);

  // casse : erreur consignée, README écrit, rien d'autre.
  assert.equal(resume.sources.casse.statut, 'échec');
  assert.deepEqual(resume.sources.casse.erreurs, ['page de résultats sans mention « vendu »']);
  assert.ok(!existsSync(join(sortie, 'casse-1.json')));
  assert.match(readFileSync(join(sortie, 'casse/README.md'), 'utf8'), /## Erreurs/);
  // nonauto : jamais lancé, aucune ligne écrite.
  assert.ok(!existsSync(join(sortie, 'nonauto')));
  assert.ok(!existsSync(join(sortie, 'nonauto-1.json')));

  // collecte.json : résumé lisible par le tri sans être pris pour une collecte, aucune citation.
  const collecte = JSON.parse(readFileSync(join(sortie, 'collecte.json'), 'utf8'));
  assert.equal(collecte.totaux.lignes, 451);
  assert.ok(!readFileSync(join(sortie, 'collecte.json'), 'utf8').includes('Sold for'));
  assert.deepEqual(readdirSync(sortie).filter((f) => f.endsWith('.json')).sort(), ['bon-1.json', 'bon-2.json', 'collecte.json', 'reseau-1.json']);
});

test('executer : une source hors de son créneau Visit-time est ignorée avec son motif, les autres continuent (#276)', async () => {
  const sortie = mkdtempSync(join(tmpdir(), 'collecte-creneau-'));
  const appels = [];
  const fetchImpl = async (url) => {
    appels.push(url);
    return new Response('User-agent: *\nVisit-time: 0000-0500', { status: 200 });
  };
  const resume = await executer({ mois: '2026-11', jour: '2026-12-01', maxRequetes: 10, sources: ['reseau', 'bon'], collecteurs: collecteursFactices(), sortie, verifier, referentiel, fetchImpl, dormir: async () => {}, maintenant: () => Date.parse('2026-12-01T06:00:00Z'), log: () => {} });
  assert.deepEqual(resume.ignorees, { reseau: 'bonhams.com : hors du créneau Visit-time 0000-0500 (UTC) de robots.txt, à 06:00 UTC ; 1 requête(s) déjà faite(s), aucune ligne gardée' });
  assert.deepEqual(Object.keys(resume.sources), ['bon']);
  assert.deepEqual([resume.totaux.reussies, resume.totaux.echouees, resume.totaux.ignorees], [1, 0, 1]);
  assert.deepEqual(appels, ['https://www.bonhams.com/robots.txt']);
  assert.ok(!existsSync(join(sortie, 'reseau-1.json')));
});

test('CLI : code 0 si au moins une source a réussi, 1 sinon ; --sources inconnu consigné', () => {
  const dossier = collecteursFactices();
  const sortie = mkdtempSync(join(tmpdir(), 'collecte-cli-'));
  const run = (...extra) => spawnSync(process.execPath, [SCRIPT, '--mois', '2026-11', '--jour', '2026-12-01', '--collecteurs', dossier, '--sortie', sortie, ...extra], { encoding: 'utf8' });
  const ok = run('--sources', 'bon,casse,inexistant');
  assert.equal(ok.status, 0, ok.stderr);
  const resume = JSON.parse(ok.stdout);
  assert.equal(resume.totaux.reussies, 1);
  assert.equal(resume.totaux.echouees, 2);
  assert.equal(resume.releve, '2026-11-30');
  const collecte = JSON.parse(readFileSync(join(sortie, 'collecte.json'), 'utf8'));
  assert.match(collecte.sources.inexistant.erreurs[0], /collecteur introuvable/);
  // Les fiches réelles : bonhams autorisé au 2026-12-01, millon à demander → nonauto ignoré.
  const seul = run('--sources', 'casse,nonauto');
  assert.equal(seul.status, 1);
  assert.match(seul.stderr, /\[casse\] échec/);
  assert.match(seul.stderr, /\[nonauto\] ignoré, fiche de légalité non autorisée/);
  const mauvais = run('--mois', 'novembre');
  assert.equal(mauvais.status, 1);
  assert.match(mauvais.stderr, /--mois attend AAAA-MM/);
});

test('renderReadme : sans note ni erreur', () => {
  const texte = renderReadme('x', { fiche: 'x', hotes: ['x.fr'], pagesLues: 0, requetes: 0, dureeMs: 0, lignes: 0, horsReferentiel: 0, fichiers: [], notes: [], erreurs: [] }, { mois: '2026-11', depuis: '2023-11-30', jusqu: '2026-11-30', jour: '2026-12-01' });
  assert.ok(!texte.includes('## Notes') && !texte.includes('## Erreurs'));
  assert.ok(texte.includes('Fichiers : aucun.'));
});
