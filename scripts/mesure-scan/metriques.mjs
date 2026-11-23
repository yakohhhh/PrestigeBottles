/**
 * Mesure de la reconnaissance d'étiquettes (#86) : fonctions pures, sans
 * image ni réseau (seul le contrôle des modèles Tesseract lit le disque). Lecture de la vérité de référence (CSV), comparaison
 * attendu / prédit par champ, décision mesurée (celle de l'application,
 * `scanData.decision` ; repli par seuils de confiance pour une version
 * antérieure à #225), agrégats avec intervalle de confiance, calibration et
 * rendu Markdown.
 *
 * Protocole : docs/protocole-mesure-scan.md.
 */
import { statSync } from 'node:fs';
import { join } from 'node:path';

export const CONDITIONS = ['nette', 'faible_lumiere', 'angle_reflet'];
export const FACES = ['etiquette', 'contre_etiquette'];
export const COLONNES = [
  'photo_id',
  'fichier',
  'bouteille_id',
  'condition',
  'face',
  'vin_id',
  'producteur',
  'cuvee',
  'millesime',
  'appellation',
  'pays',
  'format_cl',
  'code_barres',
  'sha256',
  'prix_reference_eur',
  'saisi_le',
  'exemple',
];
/** Champs comparés un à un (exactitude par champ). */
export const CHAMPS = ['vin', 'producteur', 'cuvee', 'millesime', 'appellation', 'format', 'code_barres'];
/**
 * Seuils de confiance du repli (version mesurée antérieure à #225, sans
 * `scanData.decision`) : la confiance y était un score additif.
 */
export const SEUILS_PAR_DEFAUT = Object.freeze({ confirmer: 80, corriger: 50 });
/** Décision mesurée : celle rendue par l'application (#209), ou le repli par seuils de confiance. */
export const METHODES = Object.freeze({ application: 'decision-application', seuils: 'seuils-confiance' });
/**
 * Objectif des seuils de décision de l'application (`DECISION_THRESHOLDS`,
 * docs/scan.md) : au plus 2 % de mauvais vins parmi les « confirmer ». Le
 * millésime n'y entre pas : il est lu par `detectVintage`, que ces seuils ne
 * règlent pas (un millésime lu faux reste compté dans les erreurs graves).
 */
export const MAUVAIS_VIN_MAX = 0.02;
/** Critère du repli (version antérieure à #225) : au plus 2 % d'erreurs graves parmi les photos retenues par un seuil de confiance. */
export const ERREUR_GRAVE_MAX = 0.02;
/** Issue de `scanData.decision.outcome` → décision mesurée. */
const ISSUES = Object.freeze({ confirmer: 'confirmer', corriger: 'corriger', "s'abstenir": 'abstention' });

/** Fichier présent et non vide (un téléchargement interrompu laisse un fichier vide). */
function fichierNonVide(chemin) {
  try {
    return statSync(chemin).size > 0;
  } catch {
    return false;
  }
}

/**
 * Langues dont aucun modèle Tesseract n'est dans `dossier` : ni
 * `<langue>.traineddata`, ni `<langue>.traineddata.gz` (les deux formats que
 * lit l'application, backend/src/ocr/tesseract-config.ts), non vide.
 */
export function modelesTesseractManquants(dossier, langues, existe = fichierNonVide) {
  return langues.filter((lang) => !existe(join(dossier, `${lang}.traineddata`)) && !existe(join(dossier, `${lang}.traineddata.gz`)));
}

/** Même règle que `public.slugify` (Supabase) : « Vega Sicilia Único » → « vega-sicilia-unico ». */
export function slugify(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Comparaison insensible à la casse, aux accents et à la ponctuation. */
export function normaliser(value) {
  return slugify(value).replace(/-/g, ' ');
}

/** Valeur absente : vide, « Inconnu », « Domaine Inconnu ». */
function absent(value) {
  const text = normaliser(value);
  return !text || text === 'inconnu' || text === 'domaine inconnu';
}

/** CSV RFC 4180 minimal : guillemets, virgules et retours à la ligne échappés, CRLF. */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  const source = String(text).replace(/^﻿/, '');
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (quoted) {
      if (char === '"' && source[i + 1] === '"') {
        field += '"';
        i++;
      } else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"') quoted = true;
    else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && source[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += char;
  }
  if (field !== '' || row.length) {
    row.push(field);
    rows.push(row);
  }
  const nonEmpty = rows.filter((cells) => cells.some((cell) => cell.trim() !== ''));
  if (!nonEmpty.length) return { header: [], records: [] };
  const [header, ...body] = nonEmpty;
  const names = header.map((name) => name.trim());
  const records = body.map((cells) => Object.fromEntries(names.map((name, index) => [name, (cells[index] ?? '').trim()])));
  return { header: names, records };
}

/**
 * Vérité de référence validée. Les lignes `exemple=oui` du modèle sont
 * écartées (jamais mesurées) ; toute ligne invalide est signalée.
 */
export function lireVerite(text) {
  const { header, records } = parseCsv(text);
  const erreurs = [];
  const manquantes = COLONNES.filter((name) => !header.includes(name));
  if (header.length && manquantes.length) erreurs.push(`Colonnes manquantes : ${manquantes.join(', ')}`);
  const lignes = [];
  let exemples = 0;
  const ids = new Set();
  records.forEach((record, index) => {
    const ligne = index + 2;
    if (normaliser(record.exemple) === 'oui') {
      exemples++;
      return;
    }
    const problemes = [];
    if (!record.photo_id) problemes.push('photo_id vide');
    else if (ids.has(record.photo_id)) problemes.push(`photo_id ${record.photo_id} en double`);
    if (!record.fichier) problemes.push('fichier vide');
    if (!record.bouteille_id) problemes.push('bouteille_id vide');
    if (!CONDITIONS.includes(record.condition)) problemes.push(`condition « ${record.condition} » hors ${CONDITIONS.join('/')}`);
    if (!FACES.includes(record.face)) problemes.push(`face « ${record.face} » hors ${FACES.join('/')}`);
    // Forme seulement : l'appartenance au référentiel est vérifiée par la mesure (vins hors référentiel admis).
    if (!record.vin_id || record.vin_id !== slugify(record.vin_id)) problemes.push(`vin_id « ${record.vin_id} » n'est pas un slug (minuscules, tirets)`);
    if (record.sha256 && !/^[0-9a-f]{64}$/i.test(record.sha256)) problemes.push('sha256 invalide (64 caractères hexadécimaux)');
    if (!/^(\d{4}|NV)$/.test(record.millesime)) problemes.push(`millesime « ${record.millesime} » (attendu AAAA ou NV)`);
    if (record.code_barres && !/^\d{8,14}$/.test(record.code_barres)) problemes.push(`code_barres « ${record.code_barres} » non numérique`);
    if (record.format_cl && !(centilitres(record.format_cl) > 0)) problemes.push(`format_cl « ${record.format_cl} » (attendu une contenance en cl : 75, 150, 37,5)`);
    if (record.prix_reference_eur && !(Number(record.prix_reference_eur) > 0)) problemes.push('prix_reference_eur non positif');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(record.saisi_le)) problemes.push('saisi_le absent (vérité datée AAAA-MM-JJ avant tout passage)');
    if (record.photo_id) ids.add(record.photo_id);
    if (problemes.length) erreurs.push(`Ligne ${ligne} (${record.photo_id || '?'}) : ${problemes.join(' ; ')}`);
    else lignes.push(record);
  });
  return { lignes, exemples, erreurs };
}

/**
 * Métadonnées EXIF présentes (date, appareil, position GPS) : segment APP1
 * « Exif » d'un JPEG ou bloc `eXIf` d'un PNG. Les autres formats sont refusés
 * en amont (seuls .jpg, .jpeg et .png sont mesurés).
 */
export function contientExif(octets) {
  const buffer = Buffer.from(octets);
  if (buffer[0] === 0xff && buffer[1] === 0xd8) {
    let offset = 2;
    while (offset + 4 <= buffer.length && buffer[offset] === 0xff) {
      const marqueur = buffer[offset + 1];
      if (marqueur === 0xda || marqueur === 0xd9) return false;
      const taille = buffer.readUInt16BE(offset + 2);
      if (marqueur === 0xe1 && buffer.toString('latin1', offset + 4, offset + 10) === 'Exif\0\0') return true;
      offset += 2 + taille;
    }
    return false;
  }
  if (buffer.toString('latin1', 1, 4) === 'PNG') {
    let offset = 8;
    while (offset + 8 <= buffer.length) {
      const taille = buffer.readUInt32BE(offset);
      const type = buffer.toString('latin1', offset + 4, offset + 8);
      if (type === 'eXIf') return true;
      if (type === 'IEND') return false;
      offset += 12 + taille;
    }
  }
  return false;
}

/**
 * Repli par seuils de confiance (version antérieure à #225) : confirmer
 * (résultat montré tel quel), corriger (proposé, à valider), abstention
 * (saisie manuelle).
 */
export function decision(confiance, seuils = SEUILS_PAR_DEFAUT) {
  if (typeof confiance !== 'number' || Number.isNaN(confiance)) return 'abstention';
  if (confiance >= seuils.confirmer) return 'confirmer';
  if (confiance >= seuils.corriger) return 'corriger';
  return 'abstention';
}

function memeTexte(attendu, predit) {
  if (absent(attendu)) return absent(predit);
  return !absent(predit) && normaliser(attendu) === normaliser(predit);
}

function memeMillesime(attendu, predit) {
  if (attendu === 'NV') return predit === null || predit === undefined || predit === 'NV';
  return predit !== null && predit !== undefined && String(predit) === attendu;
}

/** Millésime lu et faux (non lu : l'application le demande, elle n'affirme rien). */
function millesimeLuFaux(attendu, predit) {
  return predit !== null && predit !== undefined && !memeMillesime(attendu, predit);
}

/** « 75 », « 37,5 » → nombre de centilitres (NaN si illisible). */
function centilitres(value) {
  return Number(String(value ?? '').trim().replace(',', '.'));
}

/**
 * Format exact. `null` (non mesuré) si la version mesurée n'extrait pas le
 * format ou si la vérité ne le donne pas ; un format non lu compte faux.
 */
function memeFormat(attendu, predit) {
  if (predit === undefined) return null;
  const cl = centilitres(attendu);
  if (!(cl > 0)) return null;
  return typeof predit === 'number' && Math.abs(predit - cl) < 0.05;
}

/** Erreur grave : confirmé d'office avec un mauvais vin ou un millésime lu faux. */
function estGrave(choix, evaluation) {
  return choix === 'confirmer' && (!evaluation.champs.vin || evaluation.millesimeFaux);
}

/**
 * Compare une photo à sa vérité. `prediction` est la sortie du pipeline
 * ramenée par `versPrediction` à : methode, decision (celle de
 * l'application, `null` avant #225), regle, vin_id, candidats, producteur,
 * cuvee, millesime, appellation, format_cl (`undefined` = non extrait par la
 * version mesurée), code_barres, confiance, prix_eur. Sans décision de
 * l'application, la décision est déduite de la confiance et de `seuils`
 * (repli). Les durées sont mesurées à part (le rapport reste déterministe).
 */
export function evaluerPhoto(verite, prediction, seuils = SEUILS_PAR_DEFAUT, { auReferentiel = true } = {}) {
  const codeAttendu = verite.code_barres || null;
  const codeLu = prediction.code_barres || null;
  const champs = {
    vin: Boolean(prediction.vin_id) && prediction.vin_id === verite.vin_id,
    producteur: memeTexte(verite.producteur, prediction.producteur),
    cuvee: memeTexte(verite.cuvee, prediction.cuvee),
    millesime: memeMillesime(verite.millesime, prediction.millesime),
    appellation: memeTexte(verite.appellation, prediction.appellation),
    format: memeFormat(verite.format_cl, prediction.format_cl),
    code_barres: codeAttendu ? codeLu === codeAttendu : codeLu === null,
  };
  const candidats = prediction.candidats ?? (prediction.vin_id ? [prediction.vin_id] : []);
  const vinEtMillesime = champs.vin && champs.millesime;
  const millesimeFaux = millesimeLuFaux(verite.millesime, prediction.millesime);
  const choix = prediction.decision ?? decision(prediction.confiance, seuils);
  const prixReference = Number(verite.prix_reference_eur) || null;
  const prixPredit = typeof prediction.prix_eur === 'number' && prediction.prix_eur > 0 ? prediction.prix_eur : null;
  return {
    photo_id: verite.photo_id,
    bouteille_id: verite.bouteille_id,
    condition: verite.condition,
    face: verite.face,
    pays: verite.pays || '?',
    vin_attendu: verite.vin_id,
    vin_predit: prediction.vin_id ?? null,
    candidats,
    millesime_attendu: verite.millesime,
    millesime_predit: prediction.millesime ?? null,
    confiance: typeof prediction.confiance === 'number' ? prediction.confiance : null,
    champs,
    vinEtMillesime,
    millesimeFaux,
    // Le bon vin est désigné ou figure parmi les cuvées proposées (utile pour « corriger »).
    bonVinPropose: champs.vin || candidats.includes(verite.vin_id),
    // Vin hors référentiel : l'identification est impossible, ne rien confirmer est le bon résultat.
    auReferentiel,
    methode: prediction.methode ?? (prediction.decision ? METHODES.application : METHODES.seuils),
    decision: choix,
    regle: prediction.regle ?? null,
    // Erreur grave : l'application confirme d'office un mauvais vin ou un millésime lu faux.
    erreurGrave: estGrave(choix, { champs, millesimeFaux }),
    codeBarres: { attendu: Boolean(codeAttendu), lu: Boolean(codeLu), correct: Boolean(codeAttendu) && codeLu === codeAttendu },
    erreurPrix: prixReference && prixPredit ? Math.abs(prixPredit - prixReference) / prixReference : null,
  };
}

/** Même photo décidée par d'autres seuils de confiance (repli antérieur à #225 seulement). */
export function redecider(evaluation, seuils) {
  const choix = decision(evaluation.confiance, seuils);
  return { ...evaluation, decision: choix, erreurGrave: estGrave(choix, evaluation) };
}

/**
 * Décision mesurée sur l'ensemble du passage : `decision-application`,
 * `seuils-confiance`, `mixte` (deux versions mêlées) ou `aucune` (tous les
 * passages ont échoué). Les échecs du pipeline ne comptent pas.
 */
export function methodeDuPassage(evaluations) {
  const methodes = new Set(evaluations.map((item) => item.methode).filter((methode) => methode && methode !== 'echec'));
  if (methodes.size > 1) return 'mixte';
  return methodes.size ? [...methodes][0] : 'aucune';
}

/** Intervalle de Wilson à 95 % : honnête sur de petits effectifs (jamais 0 % ou 100 % « certains »). */
export function wilson(k, n, z = 1.96) {
  if (!n) return null;
  const p = k / n;
  const denominateur = 1 + (z * z) / n;
  const centre = (p + (z * z) / (2 * n)) / denominateur;
  const marge = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / denominateur;
  return [arrondi(Math.max(0, centre - marge)), arrondi(Math.min(1, centre + marge))];
}

function arrondi(value, decimales = 4) {
  const facteur = 10 ** decimales;
  return Math.round(value * facteur) / facteur;
}

export function proportion(k, n) {
  return { k, n, taux: n ? arrondi(k / n) : null, ic95: wilson(k, n) };
}

/** Quantile par rang le plus proche (p50, p95), `null` sans valeur. */
export function quantile(values, q) {
  const sorted = values.filter((value) => typeof value === 'number').sort((a, b) => a - b);
  if (!sorted.length) return null;
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(q * sorted.length) - 1))];
}

function compter(items, predicate) {
  return items.reduce((total, item) => total + (predicate(item) ? 1 : 0), 0);
}

/** Vin désigné faux (hors référentiel compris) : ce que bornent les seuils de décision quand l'application confirme. */
function mauvaisVin(item) {
  return !item.champs.vin;
}

/** Indicateurs d'un ensemble de photos évaluées. */
export function agreger(evaluations) {
  const n = evaluations.length;
  const champs = {};
  // Identification mesurée sur les seuls vins du référentiel : hors référentiel, elle est impossible.
  const auReferentiel = evaluations.filter((item) => item.auReferentiel !== false);
  const horsReferentiel = evaluations.filter((item) => item.auReferentiel === false);
  for (const champ of CHAMPS) {
    const base = champ === 'vin' ? auReferentiel : evaluations;
    const mesurees = base.filter((item) => item.champs[champ] !== null);
    champs[champ] = proportion(compter(mesurees, (item) => item.champs[champ]), mesurees.length);
  }
  const confirmes = evaluations.filter((item) => item.decision === 'confirmer');
  const corriges = auReferentiel.filter((item) => item.decision === 'corriger');
  const avecCode = evaluations.filter((item) => item.codeBarres.attendu);
  const sansCode = evaluations.filter((item) => !item.codeBarres.attendu);
  const erreursPrix = evaluations.map((item) => item.erreurPrix).filter((value) => value !== null);
  return {
    photos: n,
    bouteilles: new Set(evaluations.map((item) => item.bouteille_id)).size,
    champs,
    identificationVinMillesime: proportion(compter(auReferentiel, (item) => item.vinEtMillesime), auReferentiel.length),
    // Hors référentiel : part des photos confirmées à tort (toutes sont aussi des erreurs graves).
    horsReferentiel: proportion(compter(horsReferentiel, (item) => item.decision === 'confirmer'), horsReferentiel.length),
    decisions: {
      confirmer: proportion(confirmes.length, n),
      corriger: proportion(compter(evaluations, (item) => item.decision === 'corriger'), n),
      abstention: proportion(compter(evaluations, (item) => item.decision === 'abstention'), n),
    },
    // Mauvais vin ou millésime lu faux, confirmé d'office (toutes les photos).
    erreursGraves: proportion(compter(evaluations, (item) => item.erreurGrave), n),
    // Objectif de `DECISION_THRESHOLDS` : au plus 2 % de mauvais vins parmi les confirmés (millésime exclu).
    mauvaisConfirmes: proportion(compter(confirmes, mauvaisVin), confirmes.length),
    justesseConfirmes: proportion(compter(confirmes, (item) => item.vinEtMillesime), confirmes.length),
    // « corriger » sur un vin du référentiel : le bon vin est-il proposé ?
    propositionsUtiles: proportion(compter(corriges, (item) => item.bonVinPropose), corriges.length),
    codeBarres: {
      decodage: proportion(compter(avecCode, (item) => item.codeBarres.correct), avecCode.length),
      lecturesFausses: proportion(compter(avecCode, (item) => item.codeBarres.lu && !item.codeBarres.correct), avecCode.length),
      lecturesFantomes: proportion(compter(sansCode, (item) => item.codeBarres.lu), sansCode.length),
    },
    prix: { n: erreursPrix.length, erreurRelativeMediane: erreursPrix.length ? arrondi(quantile(erreursPrix, 0.5)) : null },
  };
}

/** Agrégats par valeur d'une clé (condition, pays, face), dans l'ordre alphabétique. */
export function agregerPar(evaluations, cle) {
  const groupes = new Map();
  for (const item of evaluations) {
    const valeur = item[cle] ?? '?';
    if (!groupes.has(valeur)) groupes.set(valeur, []);
    groupes.get(valeur).push(item);
  }
  return Object.fromEntries([...groupes.keys()].sort().map((valeur) => [valeur, agreger(groupes.get(valeur))]));
}

/**
 * Partition déterministe par bouteille (jamais par photo : les trois
 * conditions d'une même bouteille restent du même côté) : une bouteille sur
 * deux, dans l'ordre des identifiants, sert à calibrer, l'autre à mesurer.
 */
export function partitionParBouteille(evaluations) {
  const bouteilles = [...new Set(evaluations.map((item) => item.bouteille_id))].sort();
  const calibrage = new Set(bouteilles.filter((_, index) => index % 2 === 0));
  return {
    calibrage: evaluations.filter((item) => calibrage.has(item.bouteille_id)),
    test: evaluations.filter((item) => !calibrage.has(item.bouteille_id)),
  };
}

/**
 * Repli antérieur à #225 seulement (la confiance était alors un score
 * additif dont l'application ne tirait aucune décision). Seuils calibrés :
 * `confirmer` est le plus bas seuil pour lequel les
 * résultats confirmés ont au plus `erreurGraveMax` d'erreurs graves (mauvais
 * vin ou millésime lu faux) ;
 * `corriger` le plus bas seuil pour lequel la proposition (entre les deux
 * seuils) désigne le bon vin au moins une fois sur deux (`propositionUtileMin`).
 * Sans seuil satisfaisant : 101 (jamais de confirmation d'office).
 */
export function calibrerSeuils(evaluations, { erreurGraveMax = ERREUR_GRAVE_MAX, propositionUtileMin = 0.5, pas = 5, effectifMin = 5 } = {}) {
  const courbe = [];
  for (let seuil = 0; seuil <= 100; seuil += pas) {
    const retenus = evaluations.filter((item) => item.confiance !== null && item.confiance >= seuil);
    const faux = compter(retenus, (item) => estGrave('confirmer', item));
    courbe.push({
      seuil,
      couverture: proportion(retenus.length, evaluations.length).taux,
      retenus: retenus.length,
      tauxFaux: retenus.length ? arrondi(faux / retenus.length) : null,
    });
  }
  const confirmer = courbe.find((point) => point.retenus >= effectifMin && point.tauxFaux <= erreurGraveMax)?.seuil ?? 101;
  let corriger = confirmer;
  for (let seuil = 0; seuil < confirmer; seuil += pas) {
    const bande = evaluations.filter((item) => item.auReferentiel !== false && item.confiance !== null && item.confiance >= seuil && item.confiance < confirmer);
    if (bande.length >= effectifMin && compter(bande, (item) => item.champs.vin) / bande.length >= propositionUtileMin) {
      corriger = seuil;
      break;
    }
  }
  return { seuils: { confirmer, corriger }, criteres: { erreurGraveMax, propositionUtileMin, pas, effectifMin }, courbe };
}

/**
 * Résultats par règle de décision de l'application (`scanData.decision.code` :
 * `cuvee-exacte`, `code-barres-local`, `nom-court`…), dans l'ordre
 * alphabétique : c'est ce qui dit quelle règle confirme un mauvais vin ou
 * propose mal. Un millésime lu faux n'est pas imputé à la règle : la
 * décision ne lit pas le millésime.
 */
export function parRegle(evaluations) {
  const groupes = new Map();
  for (const item of evaluations) {
    const regle = item.regle ?? (item.methode === 'echec' ? 'echec-du-pipeline' : 'sans-regle');
    if (!groupes.has(regle)) groupes.set(regle, []);
    groupes.get(regle).push(item);
  }
  return [...groupes.keys()].sort().map((regle) => {
    const items = groupes.get(regle);
    const confirmes = items.filter((item) => item.decision === 'confirmer');
    const corriges = items.filter((item) => item.decision === 'corriger' && item.auReferentiel !== false);
    return {
      regle,
      decisions: [...new Set(items.map((item) => item.decision))].sort(),
      photos: items.length,
      mauvaisConfirmes: proportion(compter(confirmes, mauvaisVin), confirmes.length),
      bonVinPropose: proportion(compter(corriges, (item) => item.bonVinPropose), corriges.length),
    };
  });
}

/**
 * Objectif « au plus `max` de mauvais vins parmi les confirmés » : `tenu` si
 * la borne haute de l'intervalle à 95 % est sous l'objectif, `non contredit`
 * si seul le taux l'est (effectif trop petit pour le démontrer), `depasse`
 * sinon.
 */
export function verdictObjectif(mesure, max = MAUVAIS_VIN_MAX) {
  if (!mesure?.n) return 'non mesurable';
  if (mesure.ic95[1] <= max) return 'tenu';
  return mesure.taux <= max ? 'non contredit' : 'depasse';
}

/**
 * Calibration (§5 du protocole), sur une bouteille sur deux ; les chiffres
 * publiés viennent de l'autre moitié.
 *
 * - Décision de l'application : ses seuils (`DECISION_THRESHOLDS`) portent
 *   sur le texte lu (mots, lettres, cuvées proposées), pas sur la confiance,
 *   et la mesure ne les rejoue pas. Elle donne, sur la moitié de calibrage,
 *   les résultats par règle (où régler) et, sur la moitié test, l'objectif
 *   de ces seuils : ≤ 2 % de mauvais vins parmi les confirmés. Les erreurs
 *   graves (millésime lu faux compris) sont publiées à côté, hors objectif.
 * - Repli (version antérieure à #225) : seuils de confiance calibrés sur la
 *   moitié de calibrage (au plus `erreurGraveMax` d'erreurs graves),
 *   appliqués à la moitié test.
 */
export function calibrer(evaluations, methode, { mauvaisVinMax = MAUVAIS_VIN_MAX, erreurGraveMax = ERREUR_GRAVE_MAX } = {}) {
  const { calibrage, test } = partitionParBouteille(evaluations);
  const base = { methode, photos: calibrage.length, photosTest: test.length };
  if (methode === METHODES.application) {
    const mesureTest = agreger(test);
    return {
      ...base,
      criteres: { mauvaisVinMax },
      regles: parRegle(calibrage),
      test: mesureTest,
      verdict: verdictObjectif(mesureTest.mauvaisConfirmes, mauvaisVinMax),
    };
  }
  const resultat = calibrerSeuils(calibrage, { erreurGraveMax });
  return { ...base, ...resultat, test: agreger(test.map((item) => redecider(item, resultat.seuils))) };
}

/** Référentiel réduit à ce que la mesure compare (`vin_id` = slug du nom du vin, comme en base). */
export function indexerReferentiel(vins) {
  return vins.map((vin) => ({
    id: slugify(vin.name),
    producteur: vin.producer,
    cuvee: vin.name,
    appellation: vin.appellation,
    noms: [vin.name, ...(vin.aliases ?? [])].map(normaliser),
  }));
}

/**
 * Repli pour une version antérieure à #225, qui ne renvoie aucun identifiant
 * du référentiel : on rapproche le nom affiché à l'utilisateur
 * (`detectedDomain`, puis le nom du produit lu par code-barres) d'un nom ou
 * alias du référentiel, à l'identique après normalisation ; un nom de
 * producteur ne désigne un vin que s'il n'en a qu'un. Jamais de rapprochement
 * approché : la mesure ne doit pas être plus indulgente que l'application.
 */
export function resoudreVin(scanData, referentiel) {
  const candidats = [scanData.detectedDomain, scanData.productName].filter((value) => !absent(value)).map(normaliser);
  for (const candidat of candidats) {
    const parNom = referentiel.filter((vin) => vin.noms.includes(candidat));
    if (parNom.length === 1) return { vin: parNom[0], producteur: parNom[0].producteur };
    const parProducteur = referentiel.filter((vin) => normaliser(vin.producteur) === candidat);
    if (parProducteur.length === 1) return { vin: parProducteur[0], producteur: parProducteur[0].producteur };
    if (parProducteur.length > 1) return { vin: null, producteur: parProducteur[0].producteur };
  }
  return { vin: null, producteur: absent(scanData.detectedDomain) ? null : scanData.detectedDomain };
}

/**
 * Vin désigné par l'application (#209) : `wineId` (slug du référentiel, cuvée
 * confirmée), sinon l'unique cuvée proposée dans `candidates` ; plusieurs
 * cuvées proposées : aucune n'est désignée (l'utilisateur choisit), elles
 * restent dans `candidats`. `null` si la version mesurée ne renvoie ni
 * `wineId` ni `candidates` (antérieure à #225).
 */
export function vinDeLApplication(scanData, referentiel) {
  const proposes = Array.isArray(scanData.candidates) ? scanData.candidates.filter((candidat) => candidat?.wineId) : null;
  if (scanData.wineId === undefined && proposes === null) return null;
  const id = scanData.wineId || (proposes?.length === 1 ? proposes[0].wineId : null);
  const connu = id ? referentiel.find((vin) => vin.id === id) : null;
  const propose = id ? proposes?.find((candidat) => candidat.wineId === id) : null;
  const producteur = connu?.producteur ?? propose?.producer ?? scanData.producer ?? null;
  return {
    vin: id ? { id, producteur, cuvee: connu?.cuvee ?? propose?.name ?? null } : null,
    producteur: producteur ?? (absent(scanData.detectedDomain) ? null : scanData.detectedDomain),
    candidats: [...new Set([...(id ? [id] : []), ...(proposes ?? []).map((candidat) => candidat.wineId)])],
  };
}

/** Contenance en centilitres (`scanData.format.volumeMl`) ; `undefined` si la version mesurée ne l'extrait pas. */
function formatCl(format) {
  if (format === undefined) return undefined;
  const ml = Number(format?.volumeMl);
  return ml > 0 ? Math.round(ml) / 10 : null;
}

/** Exception du pipeline : comptée en abstention, jamais en réussite. */
export function predictionEchec() {
  return {
    methode: 'echec',
    decision: 'abstention',
    regle: null,
    versionSeuils: null,
    vin_id: null,
    candidats: [],
    producteur: null,
    cuvee: null,
    millesime: null,
    appellation: null,
    format_cl: undefined,
    code_barres: null,
    confiance: null,
    prix_eur: null,
  };
}

/**
 * Sortie `OcrService.scanLabel` → prédiction comparable à la vérité. La
 * décision est celle de l'application (`scanData.decision.outcome`) ; sans
 * elle (version antérieure à #225), `decision` vaut `null` et l'évaluation
 * retombe sur les seuils de confiance.
 */
export function versPrediction(resultat, referentiel) {
  if (!resultat) return predictionEchec();
  const { scanData, valuation } = resultat;
  const issue = ISSUES[scanData.decision?.outcome] ?? null;
  const application = vinDeLApplication(scanData, referentiel);
  const repli = application ? null : resoudreVin(scanData, referentiel);
  const vin = application ? application.vin : repli.vin;
  return {
    methode: issue ? METHODES.application : METHODES.seuils,
    decision: issue,
    regle: issue ? (scanData.decision.code ?? null) : null,
    versionSeuils: issue ? (scanData.decision.thresholdsVersion ?? null) : null,
    vin_id: vin?.id ?? null,
    candidats: application ? application.candidats : vin ? [vin.id] : [],
    producteur: application ? application.producteur : repli.producteur,
    cuvee: vin?.cuvee ?? null,
    millesime: scanData.detectedVintage ?? null,
    appellation: absent(scanData.detectedAppellation) ? null : scanData.detectedAppellation,
    format_cl: formatCl(scanData.format),
    code_barres: scanData.barcode ?? null,
    // Repère d'affichage : depuis #225, dérivé de la décision (ce n'est plus ce qui la fonde).
    confiance: scanData.confidence,
    prix_eur: valuation?.estimatedMid ?? null,
  };
}

/** Hors référentiel, ne rien confirmer et ne proposer aucun vin du référentiel est le bon résultat. */
function bonResultatHorsReferentiel(item) {
  return item.auReferentiel === false && item.decision !== 'confirmer' && !item.vin_predit && !(item.candidats ?? []).length;
}

/** Les pires erreurs d'abord : confirmées à tort, puis par confiance décroissante. */
export function piresErreurs(evaluations, limite = 10) {
  return evaluations
    .filter((item) => !item.vinEtMillesime && !bonResultatHorsReferentiel(item))
    .sort((a, b) => Number(b.erreurGrave) - Number(a.erreurGrave) || (b.confiance ?? -1) - (a.confiance ?? -1) || a.photo_id.localeCompare(b.photo_id))
    .slice(0, limite);
}

/** Indicateurs du tableau avant / après, dans l'ordre du protocole. */
const INDICATEURS = [
  ['Identification vin + millésime', (r) => r.identificationVinMillesime.taux],
  ...CHAMPS.map((champ) => [`Exactitude ${champ}`, (r) => r.champs[champ].taux]),
  ['Abstention', (r) => r.decisions.abstention.taux],
  ['Erreurs graves (confirmé à tort)', (r) => r.erreursGraves.taux],
  // Absents des rapports produits avant ces indicateurs : « n/a ».
  ['Mauvais vin confirmé (parmi les confirmés)', (r) => r.mauvaisConfirmes?.taux ?? null],
  ['Bon vin proposé (corriger)', (r) => r.propositionsUtiles?.taux ?? null],
  ['Décodage code-barres', (r) => r.codeBarres.decodage.taux],
];

/** Libellé de la décision mesurée (rapport, comparaison). */
export function libelleMethode(methode, seuils = SEUILS_PAR_DEFAUT) {
  if (methode === METHODES.application) return "décision de l'application (`scanData.decision`)";
  if (methode === METHODES.seuils) return `repli par seuils de confiance (confirmer ≥ ${seuils.confirmer}, corriger ≥ ${seuils.corriger} ; version sans \`scanData.decision\`, antérieure à #225)`;
  return methode === 'mixte' ? 'mixte (versions mêlées : passage à refaire)' : 'aucune (tous les passages ont échoué)';
}

export function comparer(avant, apres) {
  return INDICATEURS.map(([indicateur, lire]) => {
    const a = lire(avant);
    const b = lire(apres);
    return { indicateur, avant: a, apres: b, delta: a === null || b === null ? null : arrondi(b - a) };
  });
}

/**
 * Avant / après : `reference` est le rapport JSON « avant » (nommé
 * `nomReference`), `rapport` la mesure en cours. Les seuils du repli de
 * chaque côté sont gardés pour le libellé (`--seuils` d'un passage à l'autre).
 * Un rapport antérieur au champ `methode` a été décidé par seuils de confiance.
 */
export function comparaisonAvantApres(reference, nomReference, rapport) {
  return {
    reference: nomReference,
    methodes: { avant: reference.methode ?? METHODES.seuils, apres: rapport.methode, seuilsAvant: reference.seuils ?? SEUILS_PAR_DEFAUT },
    // Langues OCR de chaque passage (null : rapport antérieur au champ `langues`).
    langues: { avant: reference.langues ?? null, apres: rapport.langues ?? null },
    lignes: comparer(reference.global, rapport.global),
  };
}

function pourcent(value) {
  return value === null || value === undefined ? 'n/a' : `${(value * 100).toFixed(1)} %`;
}

function cellule(mesure) {
  if (!mesure || !mesure.n) return 'n/a';
  return `${pourcent(mesure.taux)} (${mesure.k}/${mesure.n} ; IC95 ${pourcent(mesure.ic95[0])}–${pourcent(mesure.ic95[1])})`;
}

function tableauAgregats(titre, groupes) {
  const noms = Object.keys(groupes);
  if (!noms.length) return [];
  const lignes = [`### ${titre}`, '', `| Indicateur | ${noms.join(' | ')} |`, `|---|${noms.map(() => '---').join('|')}|`];
  for (const [indicateur, lire] of INDICATEURS) {
    lignes.push(`| ${indicateur} | ${noms.map((nom) => pourcent(lire(groupes[nom]))).join(' | ')} |`);
  }
  lignes.push(`| Photos | ${noms.map((nom) => groupes[nom].photos).join(' | ')} |`, '');
  return lignes;
}

const VERDICTS = {
  tenu: 'tenu',
  'non contredit': 'non contredit (effectif trop petit pour le démontrer)',
  depasse: 'dépassé',
  'non mesurable': 'non mesurable (aucune confirmation)',
};

function seuilsApplication(rapport) {
  const seuils = rapport.seuilsApplication;
  if (!seuils) return '';
  const valeurs = Object.entries(seuils)
    .filter(([cle]) => cle !== 'version')
    .map(([cle, valeur]) => `${cle} ${valeur}`)
    .join(', ');
  return `, seuils \`DECISION_THRESHOLDS\` version \`${seuils.version ?? '?'}\`${valeurs ? ` (${valeurs})` : ''}`;
}

function sectionCalibration(rapport) {
  const c = rapport.calibration;
  if (c.methode === METHODES.application) {
    return [
      "## Seuils de décision de l'application",
      '',
      "La mesure ne recalcule pas la décision : c'est celle de l'application. Ses seuils (`DECISION_THRESHOLDS`, backend/src/ocr/scan-decision.ts) portent sur le texte lu (mots et lettres d'un libellé, cuvées proposées), pas sur la confiance ni sur le millésime : ils se règlent dans le code (nouvelle `version`) d'après la moitié de calibrage, puis se vérifient par une nouvelle mesure sur la moitié test. Leur objectif (docs/scan.md) : au plus 2 % de mauvais vins parmi les « confirmer ».",
      '',
      `Moitié de calibrage : ${c.photos} photos (une bouteille sur deux), résultats par règle.`,
      '',
      '| Règle (`decision.code`) | Décision | Photos | Mauvais vin confirmé | Bon vin proposé (corriger) |',
      '|---|---|---|---|---|',
      ...c.regles.map((r) => `| ${r.regle} | ${r.decisions.join(', ')} | ${r.photos} | ${cellule(r.mauvaisConfirmes)} | ${cellule(r.bonVinPropose)} |`),
      '',
      `Moitié test : ${c.photosTest} photos. Mauvais vin confirmé ${cellule(c.test.mauvaisConfirmes)}, objectif ≤ ${pourcent(c.criteres.mauvaisVinMax)} : **${VERDICTS[c.verdict] ?? c.verdict}**. Abstention ${cellule(c.test.decisions.abstention)}, bon vin proposé ${cellule(c.test.propositionsUtiles)}.`,
      `Hors objectif : erreurs graves (mauvais vin ou millésime lu faux, confirmé) ${cellule(c.test.erreursGraves)} ; un millésime lu faux se corrige dans la lecture du millésime, pas dans \`DECISION_THRESHOLDS\`.`,
      '',
    ];
  }
  return [
    '## Calibration des seuils de confiance (repli)',
    '',
    "Version mesurée sans décision : les seuils de confiance remplacent la décision de l'application.",
    `Calibrés sur ${c.photos} photos (une bouteille sur deux), mesurés sur les ${c.photosTest} autres.`,
    `Seuils proposés : confirmer ≥ ${c.seuils.confirmer}, corriger ≥ ${c.seuils.corriger} (erreur grave max ${pourcent(c.criteres.erreurGraveMax)}, proposition utile min ${pourcent(c.criteres.propositionUtileMin)}).`,
    `Sur la moitié test avec ces seuils : erreurs graves ${cellule(c.test.erreursGraves)}, abstention ${cellule(c.test.decisions.abstention)}.`,
    '',
    '| Seuil | Couverture | Retenues | Mauvais vin ou millésime lu faux |',
    '|---|---|---|---|',
    ...c.courbe.filter((point) => point.seuil % 10 === 0).map((point) => `| ${point.seuil} | ${pourcent(point.couverture)} | ${point.retenus} | ${pourcent(point.tauxFaux)} |`),
    '',
  ];
}

/** Rapport Markdown déterministe (aucune date d'exécution ni durée : deux passages identiques donnent le même texte). */
export function rendreMarkdown(rapport) {
  const g = rapport.global;
  const methode = rapport.methode ?? METHODES.seuils;
  const lignes = [
    `# Mesure de la reconnaissance d'étiquettes — ${rapport.nom}`,
    '',
    `Protocole : docs/protocole-mesure-scan.md (#86). Moteur : ${rapport.moteur}. Vérité saisie le ${rapport.veriteSaisieLe ?? 'n/a'}.${rapport.backend ? ` Backend mesuré : ${rapport.backend}.` : ''}${rapport.langues ? ` Langues OCR : ${rapport.langues}.` : ''}`,
    `Corpus : ${g.photos} photos, ${g.bouteilles} bouteilles.`,
    `Décision mesurée : ${libelleMethode(methode, rapport.seuils)}${methode === METHODES.application ? seuilsApplication(rapport) : ''}.`,
    `Vin : ${methode === METHODES.application ? "identifiant renvoyé par l'application (`wineId`, sinon la cuvée unique de `candidates`)" : 'rapprochement exact du nom affiché sur le référentiel'}.`,
    '',
    '> Effectifs petits : lire chaque taux avec son intervalle de confiance à 95 % (Wilson). Aucun résultat ne se généralise au-delà du corpus mesuré.',
    '',
    '## Indicateurs globaux',
    '',
    '| Indicateur | Valeur |',
    '|---|---|',
    `| Identification vin + millésime | ${cellule(g.identificationVinMillesime)} |`,
    ...CHAMPS.map((champ) => `| Exactitude ${champ} | ${g.champs[champ].n ? cellule(g.champs[champ]) : 'n/a (champ non extrait par la version mesurée)'} |`),
    `| Confirmé d'office | ${cellule(g.decisions.confirmer)} |`,
    `| Proposé à corriger | ${cellule(g.decisions.corriger)} |`,
    `| Abstention | ${cellule(g.decisions.abstention)} |`,
    `| Erreurs graves (confirmé avec mauvais vin ou millésime lu faux) | ${cellule(g.erreursGraves)} |`,
    `| Mauvais vin confirmé (parmi les confirmés ; objectif ≤ 2 % des seuils de décision) | ${cellule(g.mauvaisConfirmes)} |`,
    `| Justesse des résultats confirmés (vin et millésime exacts) | ${cellule(g.justesseConfirmes)} |`,
    `| Bon vin proposé (corriger, vins du référentiel) | ${cellule(g.propositionsUtiles)} |`,
    `| Décodage code-barres (code visible) | ${cellule(g.codeBarres.decodage)} |`,
    `| Code-barres lu faux | ${cellule(g.codeBarres.lecturesFausses)} |`,
    `| Code-barres lu sans code attendu | ${cellule(g.codeBarres.lecturesFantomes)} |`,
    `| Erreur de prix relative médiane | ${g.prix.n ? `${pourcent(g.prix.erreurRelativeMediane)} (${g.prix.n} photos)` : 'n/a (aucune cote produite)'} |`,
    '',
    ...tableauAgregats('Par condition', rapport.parCondition),
    ...tableauAgregats('Par pays', rapport.parPays),
    ...tableauAgregats('Par face', rapport.parFace),
    ...sectionCalibration(rapport),
    `## Pires erreurs (${rapport.piresErreurs.length}, au plus 10)`,
    '',
  ];
  if (rapport.piresErreurs.length) {
    lignes.push('| Photo | Condition | Attendu | Prédit | Confiance | Décision |', '|---|---|---|---|---|---|');
    for (const item of rapport.piresErreurs) {
      lignes.push(
        `| ${item.photo_id} | ${item.condition} | ${item.vin_attendu} ${item.millesime_attendu} | ${item.vin_predit ?? '—'} ${item.millesime_predit ?? '—'} | ${item.confiance ?? 'n/a'} | ${item.decision}${item.regle ? ` · ${item.regle}` : ''}${item.erreurGrave ? ' (grave)' : ''} |`,
      );
    }
  } else lignes.push('Aucune erreur d\'identification.');
  if (rapport.ecartees?.length) {
    lignes.push('', '## Photos écartées', '', ...rapport.ecartees.map((item) => `- ${item.photo_id} : ${item.raison}`));
  }
  if (rapport.comparaison) {
    const { methodes } = rapport.comparaison;
    lignes.push('', `## Avant / après (référence : ${rapport.comparaison.reference})`, '');
    if (methodes) {
      lignes.push(`Décision mesurée — avant : ${libelleMethode(methodes.avant, methodes.seuilsAvant)} ; après : ${libelleMethode(methodes.apres, rapport.seuils)}.`, '');
      if (methodes.avant !== methodes.apres) {
        lignes.push(
          "> Décisions mesurées différemment : l'identification et l'exactitude par champ se comparent directement ; abstention, erreurs graves et mauvais vins confirmés comparent la décision de l'application à son approximation par seuils de confiance.",
          '',
        );
      }
    }
    const langues = rapport.comparaison.langues;
    if (langues) {
      lignes.push(`Langues OCR — avant : ${langues.avant ?? 'non consignées'} ; après : ${langues.apres ?? 'non consignées'}.`, '');
      if (langues.avant && langues.apres && langues.avant !== langues.apres) {
        lignes.push("> Langues OCR différentes : l'écart mêle l'effet du code et celui des modèles chargés.", '');
      }
    }
    lignes.push('| Indicateur | Avant | Après | Écart |', '|---|---|---|---|');
    for (const row of rapport.comparaison.lignes) {
      lignes.push(`| ${row.indicateur} | ${pourcent(row.avant)} | ${pourcent(row.apres)} | ${row.delta === null ? 'n/a' : `${row.delta > 0 ? '+' : ''}${(row.delta * 100).toFixed(1)} pts`} |`);
    }
  }
  lignes.push('');
  return lignes.join('\n');
}
