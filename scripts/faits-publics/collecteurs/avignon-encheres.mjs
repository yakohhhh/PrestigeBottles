/**
 * Collecteur Hôtel des ventes d'Avignon (avignon-encheres.com, CONTRAT.md) :
 * résultats publiés sur la page de chaque vente (« Résultat : X€ » par lot),
 * prix marteau avec le taux de frais acheteur publié sur la même page.
 *
 * Méthode (collecte manuelle du 2026-11-23, portée ici) :
 *  1. liste des ventes passées `/resultats/` puis `/resultats/page/N/`
 *     (mois par mois, du plus récent au plus ancien) : ventes dont le titre
 *     parle de vins, alcools ou spiritueux ; ventes caritatives écartées ;
 *     arrêt dès que le mois passe sous `depuis` ;
 *  2. page de la vente : date (« Samedi 15 novembre 2025 »), frais
 *     (« Frais : 25% TTC Volontaires ; 14.28 % TTC pour les ventes
 *     judiciaires (lots précédés d'un astérisque) »), liste des lots
 *     (`<li>` : numéro, estimation, « Résultat : X€ », description) ;
 *  3. description → quantité et format (« 2 Bouteilles de », « Un Magnum »,
 *     « 12 blles »), millésime, libellé ; lots mixtes (plusieurs vins ou
 *     millésimes, « 1x … et 1x … ») écartés ; rapprochement exact au
 *     référentiel, jamais approché (le nom peut être accompagné de la seule
 *     appellation du vin et de son classement : « Château Palmer Margaux
 *     GCC ») ; cuvées espagnoles non rattachées → `horsReferentiel`.
 *
 * Prix : « Résultat » = prix marteau (le PDF officiel des résultats est titré
 * « sans frais ») → `enchere_marteau`, `buyer_premium_pct` publié (TTC), frais
 * judiciaires pour les lots précédés d'un astérisque. Sans taux publié (vente
 * du 16/12/2023), aucune ligne du référentiel n'est produite.
 */
import { ErreurCollecte, externalRef, indexerReferentiel, nombreDepuisLibelle, normaliserNom, prixParBouteille } from './commun.mjs';
import { creerLecteur, decoderEntites, indicesEspagnols, rapprocher, texteBrut } from './bonhams.mjs';

export const source = {
  id: 'avignon-encheres',
  fiche: 'avignon-encheres',
  hotes: ['avignon-encheres.com'],
  nature: 'enchères',
  license: "Fait public publié par l'Hôtel des ventes d'Avignon (page de la vente avec résultats), cité avec sa source",
};

const BASE = 'https://www.avignon-encheres.com';
export const LIEU = "Hôtel des ventes d'Avignon (Avignon Enchères), Avignon";
const MAX_PAGES_LISTE = 80;

/* ----------------------------------------------------------------------------
 * Outils français partagés avec lyon.mjs (dates, descriptions de catalogue).
 * À déplacer dans commun.mjs quand son responsable le souhaitera.
 * ------------------------------------------------------------------------- */

export const MOIS_FR = {
  janvier: 1, fevrier: 2, mars: 3, avril: 4, mai: 5, juin: 6, juillet: 7, aout: 8, septembre: 9, octobre: 10, novembre: 11, decembre: 12,
};
const MOTIF_MOIS = '(janvier|f[ée]vrier|mars|avril|mai|juin|juillet|ao[uû]t|septembre|octobre|novembre|d[ée]cembre)';
const sansAccents = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const iso = (annee, mois, jour) => {
  if (!(mois >= 1 && mois <= 12 && jour >= 1 && jour <= 31)) return null;
  return `${annee}-${String(mois).padStart(2, '0')}-${String(jour).padStart(2, '0')}`;
};

/** Première date française « (jour) JJ mois AAAA » d'un texte → AAAA-MM-JJ, ou null. */
export function dateFrancaise(texte) {
  const t = texteBrut(texte).toLowerCase();
  const m = t.match(new RegExp(`(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)?\\s*(\\d{1,2})(?:er)?\\s+${MOTIF_MOIS}\\s+(\\d{4})`));
  if (!m) return null;
  return iso(Number(m[3]), MOIS_FR[sansAccents(m[2])], Number(m[1]));
}

/** « Samedi 21 novembre à 10h00 » + « novembre 2026 » → AAAA-MM-JJ (année prise dans l'en-tête de mois). */
export function dateDepuisJourEtMois(texteJour, texteMoisAnnee) {
  const j = texteBrut(texteJour).toLowerCase().match(new RegExp(`(\\d{1,2})(?:er)?\\s+${MOTIF_MOIS}`));
  const ma = texteBrut(texteMoisAnnee).toLowerCase().match(new RegExp(`${MOTIF_MOIS}\\s+(\\d{4})`));
  if (!j || !ma) return null;
  return iso(Number(ma[2]), MOIS_FR[sansAccents(j[2])], Number(j[1]));
}

const NOMBRES_FR = { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12 };
const FORMATS_FR = [
  [/^(?:demi|demie|demies|1\/2|½)(?:[- ]?(?:bouteilles?|blles?|b))?$/, 'demi-bouteille'],
  [/^(?:bouteilles?|blles?|btles?|bles?|bts?|bt|b|bouts?)$/, 'bouteille'],
  [/^(?:magnums?|mags?|m)$/, 'magnum'],
  [/^(?:double[- ]?magnums?|dble[- ]?mags?|dm)$/, 'double-magnum'],
  [/^(?:jeroboams?)$/, 'jeroboam'],
  [/^(?:mathusalems?)$/, 'mathusalem'],
  [/^(?:imperiales?)$/, 'imperiale'],
];
const MOT_FORMAT = '(double[- ]?magnums?|dble[- ]?mags?|demi(?:es?)?(?:[- ]?(?:bouteilles?|blles?|b))?|1\\/2[- ]?bouteilles?|½[- ]?bouteilles?|bouteilles?|blles?|btles?|bles?|bouts?|bts?|bt|magnums?|mags?|jeroboams?|mathusalems?|imperiales?|dm|m|b)';
const MOT_COULEUR = '(?:r|b|bl|rge|rouges?|blancs?|blanches?|roses?)';
const MIXTE = /\b(?:et|\+)\s+(?:\d+|une?|deux|trois|quatre|cinq|six)\s*(?:x\b|bouteilles?|blles?|magnums?|b\b)|\bcomprenant\b|\bassortiment\b|\bpanach|\bdivers(?:es)?\b|\bdiff[ée]rent(?:e)?s\b|\bm[ée]lange|\bverticale\b|\bon (?:y )?joint\b|\bdont\b|\b\d+\s*x\b.*\b\d+\s*x\b/i;
const ANNEE_MAX = new Date().getUTCFullYear();

/**
 * Description française d'un lot → `{ judiciaire, quantite, format, millesime,
 * libelle, reste }` ou `{ judiciaire, raison }`. Quantité et format lus en tête
 * (« 2 Bouteilles de », « Un Magnum », « 6 B R », « Magnum, … ») ; libellé =
 * texte avant le millésime (sinon jusqu'au premier point), sans parenthèses.
 */
export function analyserDescriptionFr(description) {
  const brut = decoderEntites(description).replace(/\s+/g, ' ').trim();
  const judiciaire = brut.startsWith('*');
  let texte = brut.replace(/^\*\s*/, '');
  texte = texte.replace(/^(?:lot de\s+|(?:une?|1)\s+caisse\s+(?:bois\s+)?(?:de\s+|contenant\s+)?)/i, '');
  const sans = sansAccents(texte);
  let quantite = null;
  let motFormat = null;
  let debut = 0;
  const m = sans.match(new RegExp(`^(?:(\\d+)|(un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze))\\s*(?:x\\s*)?${MOT_FORMAT}\\b\\.?`));
  if (m) {
    quantite = m[1] ? Number(m[1]) : NOMBRES_FR[m[2]];
    motFormat = m[3];
    debut = m[0].length;
  } else {
    const seul = sans.match(new RegExp(`^${MOT_FORMAT}\\b[,.]?`));
    if (seul && !/^(?:b|m|dm|bt|bts)$/.test(seul[1])) {
      quantite = 1;
      motFormat = seul[1];
      debut = seul[0].length;
    }
  }
  if (!motFormat) return { judiciaire, raison: 'quantité ou format non publié en tête de description' };
  const format = FORMATS_FR.find(([motif]) => motif.test(motFormat.replace(/\s+/g, ' ')))?.[1] ?? null;
  if (!format) return { judiciaire, raison: `format non reconnu : ${motFormat}` };
  if (!(Number.isInteger(quantite) && quantite >= 1)) return { judiciaire, raison: 'quantité illisible' };
  let reste = texte.slice(debut).trim();
  let couleur = null;
  const motCouleur = sansAccents(reste).match(new RegExp(`^${MOT_COULEUR}\\b\\.?\\s*`));
  if (motCouleur && !/^blanc de/.test(sansAccents(reste))) {
    couleur = couleurNormalisee(motCouleur[0]);
    reste = reste.slice(motCouleur[0].length).trim();
  }
  reste = reste.replace(/^(?:de\s+|du\s+|des\s+|d['’]\s*|:\s*|,\s*|-\s*)+/i, '').trim();
  if (!reste) return { judiciaire, raison: 'description vide après la quantité' };
  if (MIXTE.test(reste)) return { judiciaire, raison: 'lot mixte (plusieurs vins ou millésimes)' };
  const annees = [...new Set([...reste.matchAll(/(?<!\d)(1[89]\d\d|20\d\d)(?!\d)/g)].map((x) => x[1]).filter((a) => Number(a) <= ANNEE_MAX))];
  if (annees.length > 1) return { judiciaire, raison: 'lot mixte (plusieurs vins ou millésimes)' };
  const millesime = annees[0] ?? null;
  let libelle = millesime ? reste.slice(0, reste.search(new RegExp(`(?<!\\d)${millesime}(?!\\d)`))) : reste.split(/\.(?:\s|$)|\(/)[0];
  libelle = libelle
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\b(?:millesime|millésime|vintage|cuvee|cuvée)\s*$/i, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,;:.'’"-]+|[\s,;:.'’"-]+$/g, '')
    .trim();
  const couleurFinale = sansAccents(libelle).match(new RegExp(`\\s${MOT_COULEUR}$`));
  if (couleurFinale) couleur = couleur ?? couleurNormalisee(couleurFinale[0]);
  if (!libelle) return { judiciaire, raison: 'libellé vide' };
  return { judiciaire, quantite, format, millesime, libelle, reste, couleur };
}

/** « R », « rge », « rouges » → 'rouge' ; « B », « bl », « blanche » → 'blanc' ; « rosé » → 'rose'. */
function couleurNormalisee(mot) {
  const m = sansAccents(mot).replace(/[^a-z]/g, '');
  if (/^(?:r|rge|rouges?)$/.test(m)) return 'rouge';
  if (/^(?:b|bl|blancs?|blanches?)$/.test(m)) return 'blanc';
  if (/^roses?$/.test(m)) return 'rose';
  return null;
}

/** Un vin du référentiel est-il compatible avec la couleur annoncée par le catalogue ? */
export function couleurCompatible(vin, couleur) {
  if (!couleur) return true;
  const type = vin.wineType;
  const nom = sansAccents(vin.name);
  if (couleur === 'rouge') return type === 'vin_rouge';
  if (couleur === 'blanc') return type === 'vin_blanc' || type === 'vin_liquoreux' || type === 'vin_mute' || type === 'vin_effervescent' || (type === 'champagne' && !/\brose\b/.test(nom));
  if (couleur === 'rose') return type === 'vin_rose' || /\brose\b/.test(nom);
  return true;
}

/**
 * Vins dont le nom reprend leur appellation (« Château Margaux » / Margaux,
 * « Château-Grillet ») : un catalogue peut citer l'appellation après un autre
 * domaine (« Brane-Cantenac, Château Margaux, 1986 »), ces vins ne sont donc
 * retenus que s'ils apparaissent dans la désignation principale du lot.
 */
export function vinsNommesParAppellation(referentiel) {
  const noms = new Set();
  for (const vin of referentiel) {
    if (!vin.appellation) continue;
    const nom = normaliserNom(vin.name);
    const appellation = normaliserNom(vin.appellation);
    if (nom === appellation || nom === `chateau ${appellation}` || nom === `domaine ${appellation}`) noms.add(vin.name);
  }
  return noms;
}

/** Appellation normalisée de chaque vin du référentiel qui en a une (`nom → appellation`). */
export function appellationsParVin(referentiel) {
  const appellations = new Map();
  for (const vin of referentiel) {
    const appellation = normaliserNom(vin.appellation);
    if (appellation) appellations.set(vin.name, appellation);
  }
  return appellations;
}

/** Mention de classement accolée au nom par les catalogues (« GCC », « 1er Grand Cru Classé A »), sur un libellé normalisé. */
const CLASSEMENT = /\b(?:(?:1er|premier) )?(?:gcc|(?:grand )?cru classe)(?: [ab])?\b/g;

/**
 * Libellé sans séparateur où le catalogue accole au nom du vin sa propre
 * appellation, avant ou après, et son classement (« Château Mouton Rothschild
 * Pauillac », « Saint-Emilion GCC Château Figeac ») : le reste doit être
 * exactement un nom du référentiel, et l'appellation retirée exactement celle
 * de ce vin (« Grand Cru » final facultatif). « Château Latour à Pomerol » ou
 * « Alter Ego du château Palmer Margaux » ne donnent donc rien.
 */
function rapprocherSansAppellation(index, libelle, appellations) {
  const normalise = normaliserNom(libelle);
  const mots = normalise.replace(CLASSEMENT, ' ').split(' ').filter(Boolean);
  if (mots.length < normalise.split(' ').length) {
    const vin = index.chercher(mots.join(' '));
    if (vin) return { vin, premierSegment: true };
  }
  for (let k = 1; k <= 4 && k < mots.length; k += 1) {
    for (const [reste, retire] of [
      [mots.slice(k), mots.slice(0, k)],
      [mots.slice(0, -k), mots.slice(-k)],
    ]) {
      const vin = index.chercher(reste.join(' '));
      const appellation = vin ? appellations.get(vin.name) : null;
      if (!appellation) continue;
      const citee = retire.join(' ').replace(/^(?:aoc|aop|de) /, '');
      // « Saint-Emilion GCC » pour un vin de l'appellation « Saint-Émilion Grand Cru ».
      if (citee === appellation || citee === appellation.replace(/ grand cru$/, '')) return { vin, premierSegment: true };
    }
  }
  return {};
}

/**
 * Rapprochement exact d'un libellé français : tel quel, puis sans mot de
 * couleur final (« Grange des Pères rouge »), puis sans « Champagne » en tête,
 * enfin sans l'appellation du vin ni son classement (`options.appellations`,
 * voir `rapprocherSansAppellation`).
 * `options.couleur` : couleur annoncée (le vin trouvé doit être compatible) ;
 * `options.nomsAppellation` : vins à n'accepter que dans la désignation principale.
 */
export function rapprocherFr(index, libelle, options = {}) {
  const variantes = [libelle];
  const sansCouleur = libelle.replace(new RegExp(`\\s+${MOT_COULEUR}\\s*$`, 'i'), '').trim();
  if (sansCouleur !== libelle) variantes.push(sansCouleur);
  for (const v of [...variantes]) {
    const sansChampagne = v.replace(/^champagne\s+(?:brut\s+)?/i, '').trim();
    if (sansChampagne !== v) variantes.push(sansChampagne);
  }
  for (const v of variantes) {
    const r = rapprocher(index, v);
    if (r.ambigu) return r;
    if (!r.vin) continue;
    if (!couleurCompatible(r.vin, options.couleur ?? null)) return { incompatible: `couleur ${options.couleur}` };
    if (options.nomsAppellation?.has(r.vin.name) && !r.premierSegment) return { incompatible: 'appellation citée après un autre domaine' };
    return r;
  }
  if (options.appellations && !/[,;|]/.test(libelle)) {
    for (const v of variantes) {
      const r = rapprocherSansAppellation(index, v, options.appellations);
      if (!r.vin) continue;
      if (!couleurCompatible(r.vin, options.couleur ?? null)) return { incompatible: `couleur ${options.couleur}` };
      return r;
    }
  }
  return {};
}

/* -------------------------------------------------------------------------- */

/**
 * Liste des ventes passées (`/resultats/[page/N/]`) : `[{ url, titre, date }]`
 * dans l'ordre de la page (en-têtes de mois « novembre 2026 » + items).
 */
export function ventesDeListe(html) {
  const h = String(html ?? '');
  const ventes = [];
  let moisCourant = null;
  for (const m of h.matchAll(/<h2>([^<]*?)<\/h2>|<li>\s*<a href="(https?:\/\/[^"]+\/ventes\/[^"]+)">.*?<h3>(.*?)<\/h3>\s*<p class="vente-date">(.*?)<\/p>/gs)) {
    if (m[1] !== undefined) {
      moisCourant = texteBrut(m[1]);
      continue;
    }
    ventes.push({ url: m[2], titre: texteBrut(m[3]), date: moisCourant ? dateDepuisJourEtMois(m[4], moisCourant) : null, mois: moisCourant });
  }
  return ventes;
}

export const estVenteDeVins = (titre) => /\b(?:vins?|alcools?|spiritueux)\b/i.test(texteBrut(titre));
export const estVenteCaritative = (titre) => /caritative|au profit|bienfaisance|charit/i.test(texteBrut(titre));

/**
 * Taux de frais publiés sur la page d'une vente : `{ volontaire, judiciaire }`
 * (pourcentages TTC, null si absents). Lus dans le passage qui suit « Frais ».
 */
export function fraisPublies(html) {
  const texte = texteBrut(String(html ?? '').replace(/<head>.*?<\/head>/s, ''));
  const resultat = { volontaire: null, judiciaire: null };
  const bloc = texte.match(/\bFrais\b\s*:?\s*(.{0,260})/i);
  if (!bloc) return resultat;
  for (const m of bloc[1].matchAll(/(\d+(?:[.,]\d+)?)\s*%/g)) {
    const avant = bloc[1].slice(Math.max(0, m.index - 40), m.index);
    const apres = bloc[1].slice(m.index + m[0].length, m.index + m[0].length + 60);
    // « frais judiciaires 14.28% TTC » / « 14.28 % TTC pour les ventes judiciaires »
    const judiciaire = /judiciaires?\s*(?:de\s*)?$/i.test(avant) || /^\s*(?:TTC\s*)?(?:pour (?:les |la )?ventes?\s*)?judiciaire/i.test(apres);
    const taux = Number(m[1].replace(',', '.'));
    if (judiciaire && resultat.judiciaire === null) resultat.judiciaire = taux;
    else if (!judiciaire && resultat.volontaire === null) resultat.volontaire = taux;
  }
  return resultat;
}

/**
 * Page d'une vente → `{ titre, date, frais, lots: [{ numero, url, estimation, resultat, description }] }`
 * (`resultat` : montant en euros ou null quand la page n'affiche pas de résultat).
 */
export function analyserPageVente(html) {
  const h = String(html ?? '');
  const titre = texteBrut(h.match(/<h1[^>]*>(.*?)<\/h1>/s)?.[1] ?? h.match(/<title>(.*?)<\/title>/s)?.[1]?.split(' - ')[0] ?? '');
  const corps = h.replace(/<head>.*?<\/head>/s, '');
  const date = dateFrancaise(corps.match(/<span[^>]*class="ct-span"[^>]*>([^<]*\d{4})<\/span>/)?.[1] ?? '') ?? dateFrancaise(h.match(/og:description" content="([^"]*)"/)?.[1] ?? '');
  const lots = [];
  const liste = h.match(/<ul class="wp-encheres-lots-list">(.*?)<\/ul>/s)?.[1] ?? '';
  for (const li of liste.matchAll(/<li>(.*?)<\/li>/gs)) {
    const bloc = li[1];
    const numero = texteBrut(bloc.match(/<h2>(.*?)<\/h2>/s)?.[1] ?? '').replace(/^Lot\s*n°\s*/i, '').trim();
    const url = bloc.match(/<a href="([^"]+)"/)?.[1] ?? null;
    const estimation = texteBrut(bloc.match(/<div class="lot-estimation">(.*?)<\/div>/s)?.[1] ?? '') || null;
    const resultatTexte = bloc.match(/<div class="lot-resultat">(.*?)<\/div>/s)?.[1];
    const resultat = resultatTexte && /R[ée]sultat/i.test(texteBrut(resultatTexte)) ? nombreDepuisLibelle(texteBrut(resultatTexte).replace(/^.*?:/, '')) : null;
    const description = texteBrut(bloc.match(/<div>(?!<)(.*?)<\/div>\s*<\/a>/s)?.[1] ?? bloc.match(/alt="([^"]*)"/)?.[1] ?? '');
    if (!numero || !description) continue;
    lots.push({ numero, url, estimation, resultat: Number.isFinite(resultat) && resultat > 0 ? resultat : null, resultatTexte: resultatTexte ? texteBrut(resultatTexte) : null, description });
  }
  return { titre, date, frais: fraisPublies(h), lots };
}

const formaterEuros = (n) => {
  const [entier, dec] = n.toFixed(2).split('.');
  const groupe = entier.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return dec === '00' ? groupe : `${groupe},${dec}`;
};
const dateLongue = (isoDate) => {
  const [a, m, j] = isoDate.split('-').map(Number);
  const mois = Object.keys(MOIS_FR).find((k) => MOIS_FR[k] === m);
  const libelles = { fevrier: 'février', aout: 'août', decembre: 'décembre' };
  return `${j} ${libelles[mois] ?? mois} ${a}`;
};
const quinzeMots = (texte) => texte.split(/\s+/).filter(Boolean).slice(0, 15).join(' ');

/** Collecte Avignon-enchères. Voir CONTRAT.md pour `ctx` et le format des lignes. */
export async function collecter(ctx) {
  const { depuis, jusqu, referentiel, http, log = () => {} } = ctx;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(depuis ?? '') || !/^\d{4}-\d{2}-\d{2}$/.test(jusqu ?? '')) throw new ErreurCollecte('fenêtre invalide (depuis/jusqu AAAA-MM-JJ attendus)');
  if (!Array.isArray(referentiel) || referentiel.length === 0) throw new ErreurCollecte('référentiel vide');
  if (!http || typeof http.get !== 'function') throw new ErreurCollecte('client http absent');
  const index = indexerReferentiel(referentiel);
  const nomsAppellation = vinsNommesParAppellation(referentiel);
  const appellations = appellationsParVin(referentiel);
  const nvAutorise = new Map(referentiel.map((v) => [v.name, Boolean(v.nvAllowed) || v.wineType === 'champagne' || v.wineType === 'vin_effervescent']));
  const { lire, etat } = creerLecteur(ctx);
  const lignes = [];
  const horsReferentiel = [];
  const notes = [];
  const compteurs = {};
  const compter = (cle) => {
    compteurs[cle] = (compteurs[cle] ?? 0) + 1;
  };

  // 1. Ventes de vins dans la fenêtre.
  const ventes = [];
  const moisDepuis = depuis.slice(0, 7);
  for (let page = 1; page <= MAX_PAGES_LISTE; page += 1) {
    const url = page === 1 ? `${BASE}/resultats/` : `${BASE}/resultats/page/${page}/`;
    const html = await lire(url);
    if (!html) break;
    const liste = ventesDeListe(html);
    if (liste.length === 0) {
      if (page === 1) throw new ErreurCollecte('liste des résultats illisible (aucune vente trouvée)', { url });
      break;
    }
    let plusAncienMois = null;
    for (const v of liste) {
      const moisVente = v.date?.slice(0, 7) ?? null;
      if (moisVente && (!plusAncienMois || moisVente < plusAncienMois)) plusAncienMois = moisVente;
      if (!estVenteDeVins(v.titre)) continue;
      if (estVenteCaritative(v.titre)) {
        compter('vente caritative écartée');
        continue;
      }
      if (!v.date) {
        compter('vente sans date lisible dans la liste');
        continue;
      }
      if (v.date < depuis || v.date > jusqu) continue;
      if (!ventes.some((x) => x.url === v.url)) ventes.push(v);
    }
    if (plusAncienMois && plusAncienMois < moisDepuis) break;
  }
  log(`avignon-encheres : ${ventes.length} ventes de vins dans la fenêtre`);

  // 2. Lots de chaque vente.
  for (const vente of ventes) {
    if (etat.plafondAtteint) break;
    const html = await lire(vente.url);
    if (!html) continue;
    const page = analyserPageVente(html);
    if (!page.date) {
      compter('vente sans date lisible sur sa page');
      continue;
    }
    if (page.date < depuis || page.date > jusqu) {
      compter('vente hors fenêtre (date de la page)');
      continue;
    }
    if (page.lots.length === 0) {
      compter('vente sans liste de lots');
      continue;
    }
    const titre = page.titre || vente.titre;
    const sourceTitre = `${titre} – ${dateLongue(page.date)} – Résultats (Hôtel des ventes d'Avignon)`;
    const fraisTexte = page.frais.volontaire !== null
      ? `la page de la vente indique « Frais : ${String(page.frais.volontaire).replace('.', ',')} % TTC »${page.frais.judiciaire !== null ? ` et « ${String(page.frais.judiciaire).replace('.', ',')} % TTC pour les ventes judiciaires (lots précédés d'un astérisque) »` : ''}`
      : 'aucun taux de frais acheteur publié sur la page de la vente';
    if (page.frais.volontaire === null) notes.push(`${titre} (${page.date}) : aucun taux de frais publié, aucune ligne du référentiel produite (${vente.url}).`);

    for (const lot of page.lots) {
      compter('lots lus');
      if (lot.resultat === null) {
        compter('non vendu ou résultat non publié');
        continue;
      }
      const analyse = analyserDescriptionFr(lot.description);
      if (analyse.raison) {
        compter(`écarté : ${analyse.raison}`);
        continue;
      }
      const frais = analyse.judiciaire ? page.frais.judiciaire : page.frais.volontaire;
      if (analyse.judiciaire && frais === null) {
        compter('écarté : lot judiciaire sans taux judiciaire publié');
        continue;
      }
      const rapprochement = rapprocherFr(index, analyse.libelle, { couleur: analyse.couleur, nomsAppellation, appellations });
      if (rapprochement.ambigu) {
        compter('écarté : plusieurs vins du référentiel possibles');
        continue;
      }
      if (rapprochement.incompatible) {
        compter(`écarté : rapprochement incompatible (${rapprochement.incompatible})`);
        continue;
      }
      const vin = rapprochement.vin ?? null;
      let millesime = analyse.millesime;
      if (!millesime && vin && nvAutorise.get(vin.name)) millesime = 'NV';
      if (!millesime) {
        compter(vin ? 'écarté : millésime absent' : 'hors référentiel sans millésime');
        continue;
      }
      const prix = prixParBouteille(lot.resultat, analyse.quantite);
      let note = `Lot de ${analyse.quantite} × ${analyse.format} adjugé ${formaterEuros(lot.resultat)} €`;
      if (analyse.quantite > 1) note += ` ; prix par ${analyse.format} = ${formaterEuros(lot.resultat)} ÷ ${analyse.quantite} = ${formaterEuros(prix)} €`;
      note += `. « Résultat : X€ » sur la page de la vente de la maison (le PDF officiel des résultats est titré « sans frais ») : prix marteau ; ${fraisTexte}`;
      if (analyse.judiciaire) note += ' ; lot précédé d\'un astérisque : vente judiciaire, frais judiciaires appliqués';
      note += `. Description publiée : ${lot.description.slice(0, 160)}`;
      if (lot.estimation) note += ` Estimation ${lot.estimation}.`;
      const base = {
        vintage: millesime,
        kind: 'enchere_marteau',
        price: prix,
        currency: 'EUR',
        format: analyse.format,
        lot_quantity: analyse.quantite,
        includes_buyer_premium: false,
        ...(frais !== null ? { buyer_premium_pct: frais } : {}),
        observed_at: page.date,
        country: 'FR',
        venue: LIEU,
        sale_name: titre,
        lot_number: lot.numero,
        url: vente.url,
        license: source.license,
        source_title: sourceTitre,
        source_published_at: page.date,
        evidence: quinzeMots(`${lot.resultatTexte} ${lot.description}`),
        notes: note,
      };
      if (vin) {
        if (frais === null) {
          compter('écarté : prix marteau sans taux de frais publié');
          continue;
        }
        const ligne = { wine_name: vin.name, producer: vin.producer, ...base };
        ligne.external_ref = externalRef(ligne);
        lignes.push(ligne);
        compter(`lignes ${vin.country}`);
        continue;
      }
      const indices = indicesEspagnols(normaliserNom(lot.description));
      if (!indices) {
        compter('hors référentiel (non espagnol)');
        continue;
      }
      const ligne = { wine_name: analyse.libelle, producer: '', ...indices, ...base, notes: `Hors référentiel (cuvée espagnole). ${note}` };
      ligne.external_ref = externalRef(ligne);
      horsReferentiel.push(ligne);
      compter('hors référentiel (Espagne)');
    }
  }

  if (etat.plafondAtteint) notes.push(`Plafond de ${etat.maxRequetes} requêtes atteint : collecte incomplète.`);
  if (etat.nonLues) notes.push(`${etat.nonLues} page(s) non lue(s) (statut HTTP autre que 200).`);
  notes.push(`${ventes.length} ventes de vins dans la fenêtre.`);
  notes.push(`Tri : ${Object.entries(compteurs).map(([k, v]) => `${k} ${v}`).join(' ; ')}.`);
  log(`avignon-encheres : ${lignes.length} lignes, ${horsReferentiel.length} hors référentiel, ${etat.pagesLues} pages, ${etat.requetes} requêtes`);
  return { lignes, horsReferentiel, pagesLues: etat.pagesLues, notes };
}
