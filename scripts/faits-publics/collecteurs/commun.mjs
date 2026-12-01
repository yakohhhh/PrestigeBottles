/**
 * Outils partagés par les collecteurs de la veille mensuelle (CONTRAT.md) :
 * erreur typée, normalisation des noms, index du référentiel, formats,
 * prix par bouteille, fenêtre de relevé et référence externe. Fonctions pures,
 * sans réseau ni disque.
 */
import { WINE_DESCRIPTOR_WORDS, WINE_NAME_STOP_WORDS, WINE_VARIANT_WORDS } from '../../../backend/src/market/wine-name.ts';
import { FORMAT_ML, slug } from '../regles.mjs';

/** Erreur d'un collecteur : il refuse plutôt que de deviner (`details` : contexte lisible, sans donnée personnelle). */
export class ErreurCollecte extends Error {
  constructor(message, details = {}) {
    super(message);
    this.name = 'ErreurCollecte';
    this.details = details;
  }
}

/** Minuscules, sans accents, sans ponctuation, espaces réduits : clé de rapprochement exact. */
export function normaliserNom(valeur) {
  return String(valeur ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Slug d'un nom de vin pour `external_ref` (même règle que le tri : `regles.mjs`). */
export const slugVin = (nom) => slug(nom);

/**
 * Index du référentiel par nom et alias normalisés. `chercher(libelle)` renvoie
 * `{ producer, name, country, wineType }` pour un nom ou un alias **exact**
 * après normalisation, `null` sinon ; un libellé porté par deux vins différents
 * est ambigu et ne renvoie jamais rien (`ambigus` les liste).
 * Un libellé « producteur + nom » (ex. « Vega Sicilia Único ») est aussi indexé
 * quand le nom ne commence pas déjà par le producteur.
 */
export function indexerReferentiel(referentiel) {
  const index = new Map();
  const ambigus = new Set();
  const poser = (libelle, vin) => {
    const cle = normaliserNom(libelle);
    if (!cle) return;
    const existant = index.get(cle);
    if (existant && existant !== vin) ambigus.add(cle);
    else index.set(cle, vin);
  };
  for (const vin of referentiel) {
    poser(vin.name, vin);
    for (const alias of vin.aliases ?? []) poser(alias, vin);
    if (!normaliserNom(vin.name).startsWith(normaliserNom(vin.producer))) poser(`${vin.producer} ${vin.name}`, vin);
  }
  for (const cle of ambigus) index.delete(cle);
  const chercher = (libelle) => {
    const vin = index.get(normaliserNom(libelle));
    return vin ? { producer: vin.producer, name: vin.name, country: vin.country, wineType: vin.wineType } : null;
  };
  return { chercher, ambigus: [...ambigus].sort(), taille: index.size };
}

/** Couleur d'un vin du référentiel, dans les langues des catalogues lus. */
const COULEURS = {
  vin_rouge: ['rouge', 'red', 'tinto', 'rosso', 'rot'],
  vin_blanc: ['blanc', 'white', 'blanco', 'blanca', 'bianco', 'weiss'],
  vin_rose: ['rose', 'rosado', 'rosato'],
};

/**
 * Qualificatifs qui désignent un AUTRE vin de la même propriété : couleur,
 * second ou troisième vin, sélection, mention d'élevage (mots de variante du
 * backend, `WINE_VARIANT_WORDS`, plus les formes italiennes, allemandes et
 * anglaises des catalogues). Jamais avalés par un rapprochement : seul le vin
 * lui-même les explique (son nom, ses alias, sa couleur, sa mention de
 * vieillissement). « Ch. Haut-Brion Blanc » n'est pas Château Haut-Brion,
 * « Brunello di Montalcino Riserva » n'est pas le Brunello, « La Grande Dame
 * Rosé » n'est pas La Grande Dame.
 */
export const QUALIFICATIFS = new Set([
  ...WINE_VARIANT_WORDS,
  ...Object.values(COULEURS).flat(),
  'blanche',
  'riserva',
  'seleccion',
  'selection',
  'segundo',
  'zweitwein',
  'drittwein',
]);

const motsDe = (valeur) => normaliserNom(valeur).split(' ').filter(Boolean);
const MOT_MILLESIME = /^(1[89]|20)\d\d$/;
/**
 * Mots génériques : mots vides, mentions de type, de classement ou de format du
 * backend (`wine-name.ts`), « 1er » (= « premier »), les sigles d'appellation
 * des catalogues (« Pomerol AC », « Ribera del Duero DO », « Rioja DOCa »), et
 * les mots de titre et de liaison allemands et italiens des catalogues
 * (« Zweitwein von Ch. Lafite »).
 */
const GENERIQUES = new Set([...WINE_NAME_STOP_WORDS, ...WINE_DESCRIPTOR_WORDS, '1er', 'ac', 'do', 'doca', 'dop', 'von', 'tenuta', 'weingut']);
/** Abréviations d'un mot que le vin explique déjà (« St. Emilion » pour « Saint-Émilion »). */
const ABREGES = { saint: 'st', sainte: 'ste' };

/**
 * Mots qu'un vin du référentiel explique dans un libellé publié, au-delà de la
 * clé reconnue : `propres` (mots de son nom et de ses alias, sa couleur, sa
 * mention de vieillissement, « vv » d'une cuvée « vieilles vignes », et
 * « zweitwein » si `secondVin`) peuvent être des qualificatifs ;
 * `generiques` (mots vides et mentions génériques, mots de son producteur, de
 * son appellation et de son classement) jamais. « st » / « ste » valent
 * « saint » / « sainte » quand le vin explique ce mot.
 */
export function motsExpliques(vin, { secondVin = false } = {}) {
  const propres = new Set([
    ...motsDe(vin.name),
    ...(vin.aliases ?? []).flatMap(motsDe),
    ...(COULEURS[vin.wineType] ?? []),
    ...motsDe(String(vin.agingMention ?? '').replace(/_/g, ' ')),
  ]);
  if (propres.has('vieilles') && propres.has('vignes')) propres.add('vv');
  if (propres.has('reserva')) propres.add('rva');
  if (secondVin) propres.add('zweitwein');
  const generiques = new Set([...GENERIQUES, ...motsDe(vin.producer), ...motsDe(vin.appellation ?? ''), ...motsDe(vin.classification ?? '')]);
  for (const mots of [propres, generiques]) for (const [mot, abrege] of Object.entries(ABREGES)) if (mots.has(mot)) mots.add(abrege);
  return { propres, generiques };
}

/**
 * Mots d'un libellé que le vin n'explique pas (voir `motsExpliques`) : vide,
 * le libellé désigne bien ce vin ; sinon il est plus précis (« blanc »,
 * « riserva », « le clarence », « à pomerol ») et le rapprochement est refusé.
 */
export function motsNonExpliques(mots, expliques) {
  return mots.filter((mot) => !(expliques.propres.has(mot) || MOT_MILLESIME.test(mot) || (!QUALIFICATIFS.has(mot) && expliques.generiques.has(mot))));
}

/** Motif d'un rapprochement refusé (`hors-referentiel.json`, champ `rapprochement_refuse`) : vin le plus proche et mots qu'il n'explique pas. */
export const motifRapprochementRefuse = (proche) => `libellé plus précis que « ${proche.name} » (mots en plus : « ${proche.mots} ») : rapprochement refusé`;

const LIBELLES_FORMAT = [
  [/^(demi[- ]?bouteille|half[- ]?bottle|half|media botella|media|37[,.]?5 ?cl|375 ?ml|0[,.]375 ?l)$/, 'demi-bouteille'],
  [/^(bouteille|bottle|botella|bt|btl|std|standard|75 ?cl|750 ?ml|0[,.]75 ?l|75)$/, 'bouteille'],
  [/^(magnum|magnums|mag|magnum 1[,.]5 ?l|150 ?cl|1500 ?ml|1[,.]5 ?l)$/, 'magnum'],
  [/^(double[- ]?magnum|doble magnum|dm|300 ?cl|3000 ?ml|3 ?l)$/, 'double-magnum'],
  [/^(jeroboam|jéroboam|450 ?cl|4500 ?ml|4[,.]5 ?l)$/, 'jeroboam'],
  [/^(rehoboam|réhoboam)$/, 'rehoboam'],
  [/^(mathusalem|methuselah|600 ?cl|6000 ?ml|6 ?l)$/, 'mathusalem'],
  [/^(imperiale|impériale|imperial)$/, 'imperiale'],
];

/** Volume en ml lu dans un libellé (« 50 cl », « 0,5 L », « 500ml »), ou null. */
function volumeMl(texte) {
  const m = texte.match(/(\d+(?:[.,]\d+)?)\s*(ml|cl|l|litres?|liters?)\b/);
  if (!m) return null;
  const n = Number(m[1].replace(',', '.'));
  const unite = m[2][0];
  const ml = unite === 'm' ? n : unite === 'c' ? n * 10 : n * 1000;
  return Number.isFinite(ml) && ml > 0 ? Math.round(ml) : null;
}

/**
 * Format du pipeline depuis un libellé de catalogue (« 75 cl », « 150 cl »,
 * « magnum », « botella », « mágnum », « 6 x 75cl »…). Renvoie
 * `{ format, volume_ml }` ; `format` est null quand le volume lu n'est pas un
 * format du pipeline (50 cl, 5 L…) ; `null` si rien n'est lisible.
 */
export function formatDepuisLibelle(libelle) {
  const brut = String(libelle ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/,/g, '.')
    .replace(/\s+/g, ' ')
    .trim();
  if (!brut) return null;
  // « 6 x 75cl », « 12 bouteilles 75 cl », « Magnum (150 cl) » : le format est la contenance unitaire.
  const unitaire = brut
    .replace(/^\d+ ?(x|×|bouteilles?|bottles?|botellas?|bts?) ?/, '')
    .replace(/ ?\(.*\)$/, '')
    .replace(/(\d) (?=(ml|cl|l)\b)/g, '$1')
    .trim();
  for (const [motif, format] of LIBELLES_FORMAT) if (motif.test(unitaire)) return { format, volume_ml: FORMAT_ML[format] };
  const ml = volumeMl(unitaire) ?? volumeMl(brut);
  if (ml === null) return null;
  const format = Object.entries(FORMAT_ML).find(([nom, v]) => v === ml && nom !== 'rehoboam' && nom !== 'imperiale')?.[0] ?? null;
  return { format, volume_ml: ml };
}

/**
 * Nombre lu dans un libellé de prix (« US$5,000 », « 1 250,50 € », « 1.250 »,
 * « 7,500.00 ») : le dernier séparateur suivi d'un ou deux chiffres est la
 * décimale, un groupe de trois chiffres un séparateur de milliers.
 */
export function nombreDepuisLibelle(libelle) {
  const brut = String(libelle ?? '').replace(/[^\d.,]/g, '');
  if (!brut) return NaN;
  const dernier = Math.max(brut.lastIndexOf('.'), brut.lastIndexOf(','));
  const decimales = dernier >= 0 ? brut.slice(dernier + 1) : '';
  const texte = dernier >= 0 && decimales.length > 0 && decimales.length < 3 ? `${brut.slice(0, dernier).replace(/[.,]/g, '')}.${decimales}` : brut.replace(/[.,]/g, '');
  return Number(texte);
}

/** Prix d'une bouteille du format : prix du lot divisé par la quantité, arrondi au centime. */
export function prixParBouteille(prixLot, quantite) {
  const prix = typeof prixLot === 'number' ? prixLot : nombreDepuisLibelle(prixLot);
  const n = Number(quantite);
  if (!(Number.isFinite(prix) && prix > 0)) throw new ErreurCollecte(`prix de lot illisible : ${prixLot}`);
  if (!(Number.isInteger(n) && n >= 1)) throw new ErreurCollecte(`quantité de lot illisible : ${quantite}`);
  return Math.round((prix / n) * 100) / 100;
}

const jourUtc = (date) => date.toISOString().slice(0, 10);

/**
 * Fenêtre de relevé d'un mois AAAA-MM : `jusqu` = dernier jour du mois, borné à
 * `aujourdhui` ; `depuis` = 36 mois avant la fin du mois de relevé (fenêtre de
 * la cote, `COTE_LOOKBACK_DAYS` ≈ 3 ans).
 */
export function fenetre(mois, aujourdhui = new Date()) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mois ?? '')) throw new ErreurCollecte(`mois invalide : « ${mois} » (attendu AAAA-MM)`);
  const [annee, m] = mois.split('-').map(Number);
  const finDuMois = new Date(Date.UTC(annee, m, 0));
  const limite = typeof aujourdhui === 'string' ? new Date(`${aujourdhui}T00:00:00Z`) : aujourdhui;
  const jusqu = jourUtc(finDuMois < limite ? finDuMois : limite);
  const depuis = jourUtc(new Date(Date.UTC(annee, m - 1 - 36, finDuMois.getUTCDate())));
  return { depuis, jusqu };
}

/**
 * Référence externe `maison:date:lot:slug-vin:millesime:format` d'une ligne de
 * collecte (même composition que `regles.mjs`, sans dédoublonnage : le tri
 * recalcule la référence définitive).
 */
export function externalRef(ligne) {
  const lot = ligne.lot_number ? `lot-${slug(ligne.lot_number)}` : slug(ligne.sale_name ?? 'vente').slice(0, 40);
  return [slug(ligne.venue), ligne.observed_at, lot, slugVin(ligne.wine_name), String(ligne.vintage).toLowerCase(), ligne.format ?? 'bouteille'].join(':').slice(0, 190);
}
