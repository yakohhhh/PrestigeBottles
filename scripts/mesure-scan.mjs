#!/usr/bin/env node
/**
 * Mesure de la reconnaissance d'étiquettes sur le corpus photo (#86).
 * Protocole : docs/protocole-mesure-scan.md.
 *
 *   npm run eval:scan                                   corpus-scan/ → docs/mesures/scan-derniere-mesure.{md,json}
 *   npm run eval:scan -- --nom apres-225                nom du rapport
 *   npm run eval:scan -- --comparer docs/mesures/scan-avant-225.json   tableau avant / après
 *   npm run eval:scan -- --backend-dist ../pb-avant-225/backend/dist   autre build (« avant » : ac761fbb)
 *   npm run eval:scan -- --seuils 80,50                 seuils de confiance du repli (version sans décision)
 *   npm run eval:scan -- --retirer-exif                 réécrit les images sans métadonnées, puis mesure
 *   npm run eval:scan -- --corpus <dossier> --sortie <dossier> --moteur tesseract|ollama --delai 180
 *
 * Hors réseau : Ollama coupé (moteur tesseract par défaut), aucune
 * recherche Open Food Facts, aucune base (PB_DISABLE_DATABASE=1 : index des
 * codes-barres en mémoire), cote sans source de ventes, modèles Tesseract
 * locaux obligatoires pour les langues de la version mesurée. Appelle
 * `OcrService.scanLabel`, le point d'entrée de l'application, compilé dans
 * backend/dist (ou `--backend-dist`). La décision mesurée est celle de
 * l'application (`scanData.decision`) ; repli par seuils de confiance pour
 * une version antérieure à #225.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, extname, join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import {
  METHODES,
  SEUILS_PAR_DEFAUT,
  agreger,
  agregerPar,
  calibrer,
  comparaisonAvantApres,
  contientExif,
  evaluerPhoto,
  indexerReferentiel,
  lireVerite,
  methodeDuPassage,
  modelesTesseractManquants,
  piresErreurs,
  quantile,
  rendreMarkdown,
  versPrediction,
} from './mesure-scan/metriques.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const { values: options } = parseArgs({
  options: {
    corpus: { type: 'string', default: 'corpus-scan' },
    sortie: { type: 'string', default: 'docs/mesures' },
    nom: { type: 'string', default: 'derniere-mesure' },
    moteur: { type: 'string', default: 'tesseract' },
    seuils: { type: 'string' },
    comparer: { type: 'string' },
    'backend-dist': { type: 'string' },
    'retirer-exif': { type: 'boolean', default: false },
    delai: { type: 'string', default: '180' },
  },
});

const corpusDir = resolve(root, options.corpus);
const imagesDir = join(corpusDir, 'images');
const veritePath = join(corpusDir, 'verite.csv');
const EXTENSIONS = new Set(['.jpg', '.jpeg', '.png']);

function arreter(message, code = 1) {
  console.log(message);
  process.exit(code);
}

/** Chemin lisible : relatif au dépôt s'il y est, absolu sinon. */
function affiche(chemin) {
  return chemin === root || chemin.startsWith(`${root}/`) ? relative(root, chemin) || '.' : chemin;
}

if (!['tesseract', 'ollama'].includes(options.moteur)) arreter(`Moteur inconnu « ${options.moteur} » (tesseract ou ollama).`);
if (!(Number(options.delai) > 0)) arreter(`--delai attend un nombre de secondes positif, reçu « ${options.delai} ».`);
let seuils = SEUILS_PAR_DEFAUT;
if (options.seuils) {
  const [confirmer, corriger] = options.seuils.split(',').map(Number);
  if (!(confirmer >= corriger && corriger >= 0)) arreter(`--seuils attend « confirmer,corriger » avec confirmer ≥ corriger ≥ 0, reçu « ${options.seuils} ».`);
  seuils = { confirmer, corriger };
}

// ── Corpus vide : rien à mesurer, sortie propre ─────────────────────────────
const CORPUS_VIDE = [
  `Corpus vide : aucune photo à mesurer dans ${relative(root, corpusDir)}/.`,
  'Pour constituer le corpus (docs/protocole-mesure-scan.md) :',
  `  1. cp docs/templates/corpus-scan.csv ${relative(root, veritePath)} et saisir la vérité (une ligne par photo, exemple=non) ;`,
  `  2. déposer les photos (JPEG ou PNG, sans EXIF) dans ${relative(root, imagesDir)}/ ;`,
  '  3. relancer npm run eval:scan.',
].join('\n');

if (!existsSync(veritePath)) arreter(CORPUS_VIDE, 0);
const { lignes, exemples, erreurs } = lireVerite(readFileSync(veritePath, 'utf8'));
if (erreurs.length) arreter(`Vérité de référence invalide (${relative(root, veritePath)}) :\n  ${erreurs.join('\n  ')}`);
if (!lignes.length) arreter(`${CORPUS_VIDE}\n(${exemples} ligne(s) d'exemple ignorée(s).)`, 0);

// ── Images : présence, format, absence d'EXIF, empreinte figée ──────────────
const require = createRequire(join(root, 'backend/package.json'));
const ecartees = [];
const avecExif = [];
const empreintesFausses = [];
const empreintesManquantes = [];
const aMesurer = [];
for (const verite of lignes) {
  const chemin = join(imagesDir, verite.fichier);
  if (!existsSync(chemin)) {
    ecartees.push({ photo_id: verite.photo_id, raison: `image absente (${verite.fichier})` });
    continue;
  }
  if (!EXTENSIONS.has(extname(chemin).toLowerCase())) {
    ecartees.push({ photo_id: verite.photo_id, raison: `format non mesuré (${extname(chemin)}) : convertir en JPEG` });
    continue;
  }
  let octets = readFileSync(chemin);
  if (contientExif(octets)) {
    if (options['retirer-exif']) {
      // Orientation appliquée puis métadonnées retirées (sharp ne les recopie pas par défaut).
      const sharp = require('sharp');
      const image = sharp(octets).rotate();
      octets = await (extname(chemin).toLowerCase() === '.png' ? image.png() : image.jpeg({ quality: 95 })).toBuffer();
      writeFileSync(chemin, octets);
      console.log(`EXIF retiré : ${relative(root, chemin)}`);
    } else {
      avecExif.push(relative(root, chemin));
      continue;
    }
  }
  const sha256 = createHash('sha256').update(octets).digest('hex');
  // Vérité figée : sans empreinte, rien ne prouverait qu'une mesure ultérieure porte sur les mêmes images.
  if (!verite.sha256) {
    empreintesManquantes.push(`${verite.photo_id},${sha256}`);
    continue;
  }
  if (verite.sha256.toLowerCase() !== sha256) {
    empreintesFausses.push(`${verite.photo_id} (${verite.fichier})`);
    continue;
  }
  aMesurer.push({ verite, octets, sha256 });
}
if (avecExif.length) {
  arreter(`Images avec métadonnées EXIF (date, appareil, GPS) — à retirer avant toute mesure :\n  ${avecExif.join('\n  ')}\nRelancer avec --retirer-exif pour les réécrire sans métadonnées.`);
}
if (empreintesManquantes.length) {
  arreter(`Empreinte SHA-256 absente de la vérité (colonne sha256) — à recopier dans corpus-scan/verite.csv avant toute mesure :\n  photo_id,sha256\n  ${empreintesManquantes.join('\n  ')}`);
}
if (empreintesFausses.length) {
  arreter(`Image modifiée depuis la saisie de la vérité (SHA-256 différent) :\n  ${empreintesFausses.join('\n  ')}`);
}
if (!aMesurer.length) {
  arreter(`${CORPUS_VIDE}\n(${lignes.length} ligne(s) de vérité, aucune image trouvée :\n  ${ecartees.map((item) => `${item.photo_id} : ${item.raison}`).join('\n  ')})`, 0);
}

// ── Build mesuré : backend/dist (recompilé si besoin) ou --backend-dist ───
const MODULES = ['ocr/ocr.service.js', 'market/market-valuation.service.js', 'market-data/referentiel.data.js'];
const DIST = options['backend-dist'] ? resolve(root, options['backend-dist']) : join(root, 'backend/dist');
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
    return Math.min(...MODULES.map((file) => statSync(join(DIST, file)).mtimeMs));
  } catch {
    return 0;
  }
}
if (options['backend-dist']) {
  // Build d'un autre arbre (version « avant ») : jamais recompilé ici.
  const absents = MODULES.filter((file) => !existsSync(join(DIST, file)));
  if (absents.length) {
    arreter(
      `Build absent ou incomplet dans ${DIST} (${absents.join(', ')}).\n` +
        "Dans l'arbre à mesurer : npm ci, puis npm run build:backend (docs/protocole-mesure-scan.md, §6).",
    );
  }
} else if (builtAt() < newestSource(join(root, 'backend/src'))) {
  console.log('Compilation du backend (npm run build:backend)…');
  const build = spawnSync('npm', ['run', 'build:backend'], { cwd: root, stdio: 'inherit' });
  if (build.status !== 0) process.exit(build.status ?? 1);
}
/** Module du build mesuré, `null` s'il n'existe pas dans cette version. */
function moduleDuBuild(file) {
  const chemin = join(DIST, file);
  return existsSync(chemin) ? require(chemin) : null;
}

// ── Modèles Tesseract locaux : la mesure ne télécharge rien ─────────────────
// Langues de la version mesurée : `ocrLangs()` (OCR_LANGS, défaut spa+fra+eng)
// depuis #208 ; avant, eng+fra codé en dur.
const tesseractConfig = moduleDuBuild('ocr/tesseract-config.js');
const langues = tesseractConfig ? tesseractConfig.ocrLangs() : ['eng', 'fra'];
if (tesseractConfig?.DEFAULT_OCR_LANGS && langues.join('+') !== tesseractConfig.DEFAULT_OCR_LANGS) {
  console.warn(
    `⚠️ OCR ${langues.join('+')} (OCR_LANGS) au lieu de ${tesseractConfig.DEFAULT_OCR_LANGS}, langues de l'application : ` +
      'le rapport le mentionne, il ne mesure pas la configuration de production.',
  );
}
const tessdataConfigure = process.env.TESSDATA_PATH?.trim();
if (tessdataConfigure && /^https?:/i.test(tessdataConfigure)) arreter('TESSDATA_PATH pointe vers une URL : la mesure exige des modèles locaux.');
const dossiersModeles = tessdataConfigure ? [resolve(root, tessdataConfigure)] : [join(root, 'backend'), root];
const tessdata = dossiersModeles.find((dossier) => !modelesTesseractManquants(dossier, langues).length);
if (!tessdata) {
  const manquants = modelesTesseractManquants(dossiersModeles[0], langues);
  arreter(
    `Modèles Tesseract absents (ou vides) de ${affiche(dossiersModeles[0])}/ pour ${langues.join('+')} : ` +
      `${manquants.map((lang) => `${lang}.traineddata (ou .traineddata.gz)`).join(', ')}.\n` +
      'La mesure tourne hors réseau et refuse de produire un rapport sans OCR : précharger les modèles une fois ' +
      '(docs/repository.md, « Modèles OCR ») ou définir TESSDATA_PATH (dossier local).',
  );
}

// ── Configuration hors réseau, lue à la construction du service ────────────
// Même dossier de modèles pour toutes les versions mesurées (la version
// antérieure à #208 lit aussi le cache du répertoire courant).
process.env.TESSDATA_PATH = tessdata;
process.env.OCR_BARCODE_LOOKUP = '0';
// Aucune base : l'index local des codes-barres reste en mémoire (référentiel),
// même si NEXT_PUBLIC_SUPABASE_URL et une clé secrète sont dans l'environnement.
process.env.PB_DISABLE_DATABASE = '1';
if (options.moteur === 'tesseract') {
  // Mode serverless existant : sans OLLAMA_URL, le service passe directement à Tesseract.
  delete process.env.OLLAMA_URL;
  process.env.VERCEL = '1';
} else if (!process.env.OLLAMA_URL) {
  arreter('--moteur ollama exige OLLAMA_URL (instance locale) : la mesure ne contacte aucun service distant par défaut.');
}
const supabaseAdmin = moduleDuBuild('database/supabase-admin.js');
if (supabaseAdmin?.databaseConfigured()) arreter('Base de données encore configurée malgré PB_DISABLE_DATABASE=1 : mesure arrêtée (aucune base, aucun appel).');

const { OcrService } = require(join(DIST, 'ocr/ocr.service.js'));
const { MarketValuationService } = require(join(DIST, 'market/market-valuation.service.js'));
const { REFERENTIEL_WINES } = require(join(DIST, 'market-data/referentiel.data.js'));
// Seuils de décision de l'application (#209), absents avant #225.
const seuilsApplication = moduleDuBuild('ocr/scan-decision.js')?.DECISION_THRESHOLDS ?? null;
// Aucune source de ventes : la cote reste « données insuffisantes », sans réseau ni base.
const service = new OcrService(new MarketValuationService([]));
const referentiel = indexerReferentiel(REFERENTIEL_WINES);
const idsReferentiel = new Set(referentiel.map((vin) => vin.id));
const horsReferentiel = [...new Set(aMesurer.map(({ verite }) => verite.vin_id).filter((id) => !idsReferentiel.has(id)))].sort();
if (horsReferentiel.length) console.log(`Vins hors référentiel (vérifier les fautes de frappe) : ${horsReferentiel.join(', ')}`);

// Tesseract relit ses modèles depuis le dossier courant (cache `<langue>.traineddata`) :
// on se place dans le dossier des modèles vérifié ci-dessus.
process.chdir(tessdata);
const delaiMs = Number(options.delai) * 1000;
function avecDelai(promesse) {
  let minuterie;
  const expiration = new Promise((_, rejeter) => {
    minuterie = setTimeout(() => rejeter(new Error(`délai de ${options.delai} s dépassé`)), delaiMs);
  });
  return Promise.race([promesse, expiration]).finally(() => clearTimeout(minuterie));
}

const predictions = [];
const durees = [];
const echecs = [];
let photosLues = 0;
const consoleLog = console.log;
const consoleWarn = console.warn;
const consoleError = console.error;
console.log(`Mesure de ${aMesurer.length} photo(s), moteur ${options.moteur}, OCR ${langues.join('+')} (${affiche(tessdata)}/), build ${affiche(DIST)}…`);
for (const [index, { verite, octets, sha256 }] of aMesurer.entries()) {
  const debut = performance.now();
  let resultat = null;
  const erreursService = [];
  // Les traces du service (texte OCR complet) noieraient la progression.
  console.log = () => {};
  console.warn = () => {};
  console.error = (...args) => {
    erreursService.push(args.map(String).join(' '));
    consoleError(...args);
  };
  try {
    resultat = await avecDelai(service.scanLabel(octets));
  } catch (error) {
    echecs.push({ photo_id: verite.photo_id, erreur: error instanceof Error ? error.message : String(error) });
  } finally {
    console.log = consoleLog;
    console.warn = consoleWarn;
    console.error = consoleError;
  }
  // OCR indisponible (modèle absent ou illisible) : l'application s'abstiendrait
  // sur toutes les photos ; un rapport à 100 % d'abstention ne mesurerait rien.
  const scanData = resultat?.scanData;
  if (scanData && (scanData.engine === null || scanData.decision?.code === 'ocr-indisponible')) {
    arreter(
      `OCR indisponible sur ${verite.photo_id} : mesure arrêtée, aucun rapport écrit.\n` +
        `${erreursService.join('\n') || 'Aucun moteur de lecture n\'a pu lire l\'image.'}\n` +
        `Vérifier les modèles ${langues.map((lang) => `${lang}.traineddata`).join(', ')} dans ${tessdata}.`,
    );
  }
  if (scanData && (scanData.rawText?.trim() || scanData.barcode)) photosLues++;
  const duree = Math.round(performance.now() - debut);
  durees.push({ photo_id: verite.photo_id, duree_ms: duree });
  const prediction = versPrediction(resultat, referentiel);
  predictions.push({ verite, prediction, sha256 });
  const decisionLue = prediction.decision ? `${prediction.decision}${prediction.regle ? ` (${prediction.regle})` : ''}` : `confiance ${prediction.confiance ?? 'n/a'}`;
  console.log(`  ${index + 1}/${aMesurer.length} ${verite.photo_id} (${duree} ms) → ${prediction.vin_id ?? '—'} ${prediction.millesime ?? '—'}, ${decisionLue}`);
}
// Version antérieure à #225 : un OCR en panne y rend un texte vide, sans le signaler.
if (!photosLues) {
  arreter(`Aucun texte ni code-barres lu sur ${aMesurer.length} photo(s) : OCR indisponible ou build défaillant, aucun rapport écrit.`);
}

// ── Décision mesurée, agrégats, calibration sur une bouteille sur deux ──────
// Échec du pipeline : format compté faux si la version mesurée extrait le format.
const formatExtrait = predictions.some(({ prediction }) => prediction.methode !== 'echec' && prediction.format_cl !== undefined);
for (const { prediction } of predictions) if (prediction.methode === 'echec' && formatExtrait) prediction.format_cl = null;
const evaluations = predictions.map(({ verite, prediction }) => evaluerPhoto(verite, prediction, seuils, { auReferentiel: idsReferentiel.has(verite.vin_id) }));
const methode = methodeDuPassage(evaluations);
if (methode === 'mixte') arreter('Décisions de deux versions mêlées dans le même passage : mesure arrêtée.');
if (methode === METHODES.application && options.seuils) console.log("--seuils ignoré : la décision mesurée est celle de l'application.");
const versionsSeuils = [...new Set(predictions.map(({ prediction }) => prediction.versionSeuils).filter(Boolean))].sort();

const rapport = {
  nom: options.nom,
  moteur: options.moteur,
  backend: options['backend-dist'] ?? 'backend/dist',
  langues: langues.join('+'),
  veriteSaisieLe: lignes.map((ligne) => ligne.saisi_le).sort().at(-1) ?? null,
  methode,
  seuils,
  seuilsApplication: methode === METHODES.application ? (seuilsApplication ?? { version: versionsSeuils.join(', ') || null }) : null,
  global: agreger(evaluations),
  parCondition: agregerPar(evaluations, 'condition'),
  parPays: agregerPar(evaluations, 'pays'),
  parFace: agregerPar(evaluations, 'face'),
  calibration: calibrer(evaluations, methode),
  piresErreurs: piresErreurs(evaluations),
  vinsHorsReferentiel: horsReferentiel,
  ecartees: [...ecartees, ...echecs.map((item) => ({ photo_id: item.photo_id, raison: `échec du pipeline (compté en abstention) : ${item.erreur}` }))],
  photos: evaluations.map((evaluation, index) => ({ ...evaluation, sha256: predictions[index].sha256, prediction: predictions[index].prediction })),
};
if (options.comparer) {
  const reference = JSON.parse(readFileSync(resolve(root, options.comparer), 'utf8'));
  rapport.comparaison = comparaisonAvantApres(reference, basename(options.comparer), rapport);
}

const sortieDir = resolve(root, options.sortie);
mkdirSync(sortieDir, { recursive: true });
const base = join(sortieDir, `scan-${options.nom}`);
writeFileSync(`${base}.md`, rendreMarkdown(rapport));
writeFileSync(`${base}.json`, `${JSON.stringify(rapport, null, 2)}\n`);
const valeurs = durees.map((item) => item.duree_ms);
writeFileSync(`${base}-durees.json`, `${JSON.stringify({ moteur: options.moteur, p50_ms: quantile(valeurs, 0.5), p95_ms: quantile(valeurs, 0.95), parPhoto: durees }, null, 2)}\n`);

const g = rapport.global;
const taux = (mesure) => (mesure.taux === null ? 'n/a' : `${(mesure.taux * 100).toFixed(1)} %`);
console.log(
  [
    '',
    `Décision mesurée : ${methode === METHODES.application ? "celle de l'application" : methode === METHODES.seuils ? 'repli par seuils de confiance (version antérieure à #225)' : methode}`,
    `Identification vin + millésime : ${taux(g.identificationVinMillesime)} · abstention : ${taux(g.decisions.abstention)} · erreurs graves : ${taux(g.erreursGraves)} · mauvais vin confirmé : ${taux(g.mauvaisConfirmes)}`,
    `Durée par photo : p50 ${quantile(valeurs, 0.5)} ms, p95 ${quantile(valeurs, 0.95)} ms`,
    `Rapport : ${base.startsWith(root) ? relative(root, `${base}.md`) : `${base}.md`} (+ .json, -durees.json)`,
    ecartees.length ? `${ecartees.length} photo(s) écartée(s), détail dans le rapport.` : '',
  ]
    .filter(Boolean)
    .join('\n'),
);
// Un worker Tesseract expiré peut rester en attente : fin explicite.
process.exit(0);
