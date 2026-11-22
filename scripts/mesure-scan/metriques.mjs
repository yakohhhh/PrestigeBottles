/**
 * Mesure de la reconnaissance d'étiquettes (#86) : fonctions pures, sans
 * image ni réseau. Lecture de la vérité de référence (CSV), comparaison
 * attendu / prédit par champ, décision par seuils de confiance, agrégats
 * avec intervalle de confiance, calibration des seuils et rendu Markdown.
 *
 * Protocole : docs/protocole-mesure-scan.md.
 */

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
/** Seuils provisoires tant que la calibration n'a pas été faite sur le corpus. */
export const SEUILS_PAR_DEFAUT = Object.freeze({ confirmer: 80, corriger: 50 });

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

/** confirmer (résultat montré tel quel), corriger (proposé, à valider), abstention (saisie manuelle). */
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

/**
 * Compare une photo à sa vérité. `prediction` est la sortie du pipeline
 * ramenée à : vin_id, producteur, cuvee, millesime, appellation, format_cl
 * (`undefined` = champ non extrait par le pipeline), code_barres, confiance,
 * prix_eur. Les durées sont mesurées à part (le rapport reste déterministe).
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
    format: prediction.format_cl === undefined ? null : String(prediction.format_cl ?? '') === String(verite.format_cl ?? ''),
    code_barres: codeAttendu ? codeLu === codeAttendu : codeLu === null,
  };
  const vinEtMillesime = champs.vin && champs.millesime;
  const choix = decision(prediction.confiance, seuils);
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
    millesime_attendu: verite.millesime,
    millesime_predit: prediction.millesime ?? null,
    confiance: typeof prediction.confiance === 'number' ? prediction.confiance : null,
    champs,
    vinEtMillesime,
    // Vin hors référentiel : l'identification est impossible, s'abstenir est le bon résultat.
    auReferentiel,
    decision: choix,
    // Erreur grave : résultat confirmé d'office alors que le vin ou le millésime est faux.
    erreurGrave: choix === 'confirmer' && !vinEtMillesime,
    codeBarres: { attendu: Boolean(codeAttendu), lu: Boolean(codeLu), correct: Boolean(codeAttendu) && codeLu === codeAttendu },
    erreurPrix: prixReference && prixPredit ? Math.abs(prixPredit - prixReference) / prixReference : null,
  };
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
    erreursGraves: proportion(compter(evaluations, (item) => item.erreurGrave), n),
    justesseConfirmes: proportion(compter(confirmes, (item) => item.vinEtMillesime), confirmes.length),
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
 * Seuils calibrés : `confirmer` est le plus bas seuil pour lequel les
 * résultats confirmés ont au plus `erreurGraveMax` de vin ou millésime faux ;
 * `corriger` le plus bas seuil pour lequel la proposition (entre les deux
 * seuils) désigne le bon vin au moins une fois sur deux (`propositionUtileMin`).
 * Sans seuil satisfaisant : 101 (jamais de confirmation d'office).
 */
export function calibrerSeuils(evaluations, { erreurGraveMax = 0.02, propositionUtileMin = 0.5, pas = 5, effectifMin = 5 } = {}) {
  const courbe = [];
  for (let seuil = 0; seuil <= 100; seuil += pas) {
    const retenus = evaluations.filter((item) => item.confiance !== null && item.confiance >= seuil);
    const faux = compter(retenus, (item) => !item.vinEtMillesime);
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
 * Vin du référentiel désigné par la sortie du scan. Le pipeline ne renvoie
 * pas d'identifiant : on rapproche le nom affiché à l'utilisateur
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

/** Sortie `OcrService.scanLabel` → prédiction comparable à la vérité. */
export function versPrediction(resultat, referentiel) {
  const { scanData, valuation } = resultat;
  const { vin, producteur } = resoudreVin(scanData, referentiel);
  return {
    vin_id: vin?.id ?? null,
    producteur,
    cuvee: vin?.cuvee ?? null,
    millesime: scanData.detectedVintage ?? null,
    appellation: absent(scanData.detectedAppellation) ? null : scanData.detectedAppellation,
    // Le pipeline n'extrait pas le format (75 cl, magnum) : champ non mesuré.
    format_cl: undefined,
    code_barres: scanData.barcode ?? null,
    confiance: scanData.confidence,
    prix_eur: valuation?.estimatedMid ?? null,
  };
}

/** Les pires erreurs d'abord : confirmées à tort, puis par confiance décroissante. */
export function piresErreurs(evaluations, limite = 10) {
  return evaluations
    // Une abstention sur un vin hors référentiel est le bon résultat, pas une erreur.
    .filter((item) => !item.vinEtMillesime && !(item.auReferentiel === false && item.decision === 'abstention'))
    .sort((a, b) => Number(b.erreurGrave) - Number(a.erreurGrave) || (b.confiance ?? -1) - (a.confiance ?? -1) || a.photo_id.localeCompare(b.photo_id))
    .slice(0, limite);
}

/** Indicateurs du tableau avant / après, dans l'ordre du protocole. */
const INDICATEURS = [
  ['Identification vin + millésime', (r) => r.identificationVinMillesime.taux],
  ...CHAMPS.map((champ) => [`Exactitude ${champ}`, (r) => r.champs[champ].taux]),
  ['Abstention', (r) => r.decisions.abstention.taux],
  ['Erreurs graves (confirmé à tort)', (r) => r.erreursGraves.taux],
  ['Décodage code-barres', (r) => r.codeBarres.decodage.taux],
];

export function comparer(avant, apres) {
  return INDICATEURS.map(([indicateur, lire]) => {
    const a = lire(avant);
    const b = lire(apres);
    return { indicateur, avant: a, apres: b, delta: a === null || b === null ? null : arrondi(b - a) };
  });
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

/** Rapport Markdown déterministe (aucune date d'exécution ni durée : deux passages identiques donnent le même texte). */
export function rendreMarkdown(rapport) {
  const g = rapport.global;
  const lignes = [
    `# Mesure de la reconnaissance d'étiquettes — ${rapport.nom}`,
    '',
    `Protocole : docs/protocole-mesure-scan.md (#86). Moteur : ${rapport.moteur}. Vérité saisie le ${rapport.veriteSaisieLe ?? 'n/a'}.`,
    `Corpus : ${g.photos} photos, ${g.bouteilles} bouteilles. Seuils appliqués : confirmer ≥ ${rapport.seuils.confirmer}, corriger ≥ ${rapport.seuils.corriger}.`,
    '',
    '> Effectifs petits : lire chaque taux avec son intervalle de confiance à 95 % (Wilson). Aucun résultat ne se généralise au-delà du corpus mesuré.',
    '',
    '## Indicateurs globaux',
    '',
    '| Indicateur | Valeur |',
    '|---|---|',
    `| Identification vin + millésime | ${cellule(g.identificationVinMillesime)} |`,
    ...CHAMPS.map((champ) => `| Exactitude ${champ} | ${g.champs[champ].n ? cellule(g.champs[champ]) : 'n/a (champ non extrait par le pipeline)'} |`),
    `| Confirmé d'office | ${cellule(g.decisions.confirmer)} |`,
    `| Proposé à corriger | ${cellule(g.decisions.corriger)} |`,
    `| Abstention | ${cellule(g.decisions.abstention)} |`,
    `| Erreurs graves (confirmé avec vin ou millésime faux) | ${cellule(g.erreursGraves)} |`,
    `| Justesse des résultats confirmés | ${cellule(g.justesseConfirmes)} |`,
    `| Décodage code-barres (code visible) | ${cellule(g.codeBarres.decodage)} |`,
    `| Code-barres lu faux | ${cellule(g.codeBarres.lecturesFausses)} |`,
    `| Code-barres lu sans code attendu | ${cellule(g.codeBarres.lecturesFantomes)} |`,
    `| Erreur de prix relative médiane | ${g.prix.n ? `${pourcent(g.prix.erreurRelativeMediane)} (${g.prix.n} photos)` : 'n/a (aucune cote produite)'} |`,
    '',
    ...tableauAgregats('Par condition', rapport.parCondition),
    ...tableauAgregats('Par pays', rapport.parPays),
    ...tableauAgregats('Par face', rapport.parFace),
    '## Calibration des seuils',
    '',
    `Calibrés sur ${rapport.calibration.photos} photos (une bouteille sur deux), mesurés sur les ${rapport.calibration.photosTest} autres.`,
    `Seuils proposés : confirmer ≥ ${rapport.calibration.seuils.confirmer}, corriger ≥ ${rapport.calibration.seuils.corriger} (erreur grave max ${pourcent(rapport.calibration.criteres.erreurGraveMax)}, proposition utile min ${pourcent(rapport.calibration.criteres.propositionUtileMin)}).`,
    `Sur la moitié test avec ces seuils : erreurs graves ${cellule(rapport.calibration.test.erreursGraves)}, abstention ${cellule(rapport.calibration.test.decisions.abstention)}.`,
    '',
    '| Seuil | Couverture | Retenues | Vin ou millésime faux |',
    '|---|---|---|---|',
    ...rapport.calibration.courbe.filter((point) => point.seuil % 10 === 0).map((point) => `| ${point.seuil} | ${pourcent(point.couverture)} | ${point.retenus} | ${pourcent(point.tauxFaux)} |`),
    '',
    `## Pires erreurs (${rapport.piresErreurs.length}, au plus 10)`,
    '',
  ];
  if (rapport.piresErreurs.length) {
    lignes.push('| Photo | Condition | Attendu | Prédit | Confiance | Décision |', '|---|---|---|---|---|---|');
    for (const item of rapport.piresErreurs) {
      lignes.push(
        `| ${item.photo_id} | ${item.condition} | ${item.vin_attendu} ${item.millesime_attendu} | ${item.vin_predit ?? '—'} ${item.millesime_predit ?? '—'} | ${item.confiance ?? 'n/a'} | ${item.decision}${item.erreurGrave ? ' (grave)' : ''} |`,
      );
    }
  } else lignes.push('Aucune erreur d\'identification.');
  if (rapport.ecartees?.length) {
    lignes.push('', '## Photos écartées', '', ...rapport.ecartees.map((item) => `- ${item.photo_id} : ${item.raison}`));
  }
  if (rapport.comparaison) {
    lignes.push('', `## Avant / après (référence : ${rapport.comparaison.reference})`, '', '| Indicateur | Avant | Après | Écart |', '|---|---|---|---|');
    for (const row of rapport.comparaison.lignes) {
      lignes.push(`| ${row.indicateur} | ${pourcent(row.avant)} | ${pourcent(row.apres)} | ${row.delta === null ? 'n/a' : `${row.delta > 0 ? '+' : ''}${(row.delta * 100).toFixed(1)} pts`} |`);
    }
  }
  lignes.push('');
  return lignes.join('\n');
}
