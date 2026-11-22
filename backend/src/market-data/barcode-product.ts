import { looksLikeSpirit } from '../shared/eligibility';
import type { WineTypeCode } from './contract';
import { looksLikeFortifiedWine, matchKey, normalizeCountry, regionFromText, slugify } from './normalize';
import type { WineRegionCode } from './types';
import { REGION_INFO } from '../shared/regions';

/**
 * Produits identifiés par code-barres (Open Food Facts / Open Prices, ODbL) :
 * reconnaissance vin / champagne par les catégories, type, région, pays et
 * nom de cuvée lisible. Fonctions pures, sans accès réseau.
 */

/** Corps d'une étiquette de catégorie : `en:sparkling-wines` → `sparkling-wines`. */
function tagBody(tag: string): string {
  return tag.toLowerCase().replace(/^[a-z]{2,3}:/, '');
}

function hasPart(body: string, pattern: string): boolean {
  return new RegExp(`(^|-)(${pattern})(-|$)`).test(body);
}

/** Catégories hors périmètre : spiritueux, bières, cidres, boissons aromatisées, sans alcool. */
const EXCLUDED_PARTS =
  'spirits?|spiritueux|whiske?ys?|bourbons?|scotch|cognacs?|armagnacs?|calvados|rums?|rhums?|vodkas?|gins?|tequilas?|mezcals?|brand(?:y|ies)|liqueurs?|eaux-de-vie|grappas?|piscos?|sakes?|beers?|bieres?|ciders?|cidres?|meads?|hydromels?|cocktails?|sangrias?|vermouths?|aperitifs?|aromati[sz]ed|wine-based|a-base-de-vin|non-alcoholic|alcohol-free|sans-alcool|desalcoolises?|dealcoholi[sz]ed|low-alcohol';

const WINE_TYPE_TAGS: [string, WineTypeCode][] = [
  ['champagnes?|french-champagnes?', 'champagne'],
  ['sparkling-wines?|vins-effervescents?|cremants?|proseccos?|cavas?|franciacorta|asti|sekts?|petillants?', 'vin_effervescent'],
  ['rose-wines?|vins-roses?', 'vin_rose'],
  ['fortified-wines?|vins-mutes?|sherry|sherries|jerez|xeres|ports?|portos?|madeira|vins-doux-naturels?', 'vin_mute'],
  ['sweet-wines?|dessert-wines?|vins-liquoreux|vins-moelleux|sauternes|barsac|tokaji|ice-wines?|late-harvest-wines?', 'vin_liquoreux'],
  ['red-wines?|vins-rouges?', 'vin_rouge'],
  ['white-wines?|vins-blancs?', 'vin_blanc'],
];

export interface ProductClassification {
  /** Vin tranquille, effervescent ou champagne reconnu. */
  isWine: boolean;
  /** Spiritueux (ou autre boisson hors périmètre) : exclu du site. */
  isExcluded: boolean;
  /** Type de vin, null s'il ne peut pas être établi. */
  wineType: WineTypeCode | null;
}

/**
 * Vin / champagne avéré d'après les catégories (`en:wines`, `en:champagnes`…),
 * jamais d'après le seul nom ; le nom ne sert qu'à préciser le type quand les
 * catégories se limitent à `en:wines`.
 */
export function classifyBarcodeProduct(categories: string[], name: string): ProductClassification {
  const bodies = categories.filter((tag) => typeof tag === 'string').map(tagBody);
  const excluded = bodies.some((body) => hasPart(body, EXCLUDED_PARTS)) || looksLikeSpirit(name);
  if (excluded) return { isWine: false, isExcluded: true, wineType: null };

  let wineType: WineTypeCode | null = null;
  for (const [pattern, type] of WINE_TYPE_TAGS) {
    if (bodies.some((body) => new RegExp(`^(${pattern})$`).test(body))) {
      wineType = type;
      break;
    }
  }
  const isWine = wineType !== null || bodies.some((body) => /^(wines?|vins?)$/.test(body) || /^(wines?|vins?)-(from|de|d)-/.test(body));
  if (!isWine) return { isWine: false, isExcluded: false, wineType: null };

  if (!wineType) {
    const key = matchKey(name);
    if (/\bchampagne\b/.test(key)) wineType = 'champagne';
    else if (/\b(cremant|prosecco|cava|mousseux|sparkling|petillant)\b/.test(key)) wineType = 'vin_effervescent';
    else if (looksLikeFortifiedWine(name)) wineType = 'vin_mute';
    else if (/\b(rose)\b/.test(key)) wineType = 'vin_rose';
    else if (/\b(liquoreux|moelleux|sauternes|barsac)\b/.test(key)) wineType = 'vin_liquoreux';
    else if (/\b(rouge|red|tinto|rosso)\b/.test(key)) wineType = 'vin_rouge';
    else if (/\b(blanc|white|blanco|bianco)\b/.test(key)) wineType = 'vin_blanc';
  }
  return { isWine: true, isExcluded: false, wineType };
}

const COUNTRY_ADJECTIVES: Record<string, string> = {
  french: 'FR',
  italian: 'IT',
  spanish: 'ES',
  portuguese: 'PT',
  german: 'DE',
  austrian: 'AT',
  swiss: 'CH',
  hungarian: 'HU',
  greek: 'GR',
  american: 'US',
  californian: 'US',
  australian: 'AU',
  chilean: 'CL',
  argentine: 'AR',
  argentinian: 'AR',
  'south-african': 'ZA',
  'new-zealand': 'NZ',
  lebanese: 'LB',
};

/** Pays d'origine du vin (`en:wines-from-france`, `en:french-champagnes`), pas celui du magasin. */
export function countryFromCategories(categories: string[]): string | null {
  for (const body of categories.map(tagBody)) {
    const from = body.match(/^(?:wines?|vins?)-(?:from|de|d)-(.+)$/)?.[1];
    if (from) {
      const country = normalizeCountry(from.replace(/-/g, ' ').replace(/^(la|l|les) /, ''));
      if (country) return country;
    }
    for (const [adjective, code] of Object.entries(COUNTRY_ADJECTIVES)) {
      if (body.startsWith(`${adjective}-`) && /(wines?|champagnes?)$/.test(body)) return code;
    }
  }
  return null;
}

export interface ProductOrigin {
  region: WineRegionCode;
  /** Appellation connue du référentiel portée par une catégorie (`fr:saint-joseph`). */
  appellation: { id: string; name: string } | null;
  country: string | null;
}

/**
 * Région et appellation : champagne → Champagne ; sinon appellation connue
 * citée par une catégorie, sinon indices de région (« vins du Rhône »,
 * « saint-joseph »…) limités aux régions du pays des catégories, sinon
 * « Autre » (« EspagneAutre » pour un vin espagnol). Le pays vient des
 * catégories, sinon de la région reconnue.
 */
export function originFromCategories(
  categories: string[],
  wineType: WineTypeCode,
  appellations: { id: string; name: string; region?: WineRegionCode }[] = [],
): ProductOrigin {
  const bodies = categories.map(tagBody);
  const bySlug = new Map(appellations.map((a) => [slugify(a.name), a]));
  let appellation: { id: string; name: string; region?: WineRegionCode } | undefined;
  for (const body of bodies) {
    appellation = bySlug.get(body) ?? bySlug.get(body.replace(/^(vins?|wines?)-(de|du|des|d|from)-/, ''));
    if (appellation) break;
  }
  const categoryCountry = countryFromCategories(categories);
  let region: WineRegionCode =
    wineType === 'champagne'
      ? 'Champagne'
      : (appellation?.region ?? regionFromText(bodies.map((b) => b.replace(/-/g, ' ')).join(' '), categoryCountry));
  if (region === 'Autre' && appellation?.region) region = appellation.region;
  const country = categoryCountry ?? REGION_INFO[region].country;
  return { region, appellation: appellation ? { id: appellation.id, name: appellation.name } : null, country };
}

/** Marque d'affichage : première marque publiée, majuscules intégrales adoucies. */
export function brandFromProduct(brands: string | null | undefined): string | null {
  const first = brands?.split(',')[0]?.trim().replace(/\s+/g, ' ');
  if (!first || first.length > 120 || !matchKey(first)) return null;
  if (first === first.toUpperCase() && /[A-Z]{3}/.test(first)) {
    return first.toLowerCase().replace(/(^|[\s'’.-])(\p{L})/gu, (_, sep: string, letter: string) => sep + letter.toUpperCase());
  }
  return first;
}

/** Libellé sans contenance, mentions administratives ni millésime. */
export function cleanProductName(name: string): string {
  return name
    .replace(/\b\d+(?:[.,]\d+)?\s?(?:cl|ml|l|ltr|litres?|liters?)\b\.?/gi, ' ')
    .replace(/\b(?:aoc|aop|igp|vdf|doc|docg)\b\.?/gi, ' ')
    .replace(/\b(?:18|19|20)\d{2}\b/g, ' ')
    .replace(/[|/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,;:–—-]+|[\s,;:–—-]+$/g, '')
    .trim();
}

/** Retire de `words` la première occurrence (insensible aux accents / casse / tirets) de la suite `remove`. */
function removeSequence(words: string[], remove: string[]): string[] {
  if (remove.length === 0) return words;
  // Un mot peut porter plusieurs jetons (« Laurent-Perrier » → laurent, perrier).
  const tokens = words.flatMap((word, index) => matchKey(word).split(' ').filter(Boolean).map((key) => ({ key, index })));
  for (let start = 0; start + remove.length <= tokens.length; start += 1) {
    if (remove.every((token, offset) => tokens[start + offset].key === token)) {
      const first = tokens[start].index;
      const last = tokens[start + remove.length - 1].index;
      return words.filter((_, index) => index < first || index > last);
    }
  }
  return words;
}

/**
 * Nom de cuvée lisible depuis un produit à code-barres : producteur canonique
 * + mentions distinctives du nom commercial, sans répéter la marque ni le
 * mot « Champagne » (« Champagne Rosé Impérial » de Moët & Chandon →
 * « Moët & Chandon Rosé Impérial »). Sans mention distinctive :
 * « Ruinart (cuvée non précisée) » plutôt qu'un nom inventé.
 */
export function wineNameFromProduct(producerName: string, productName: string, brand?: string | null): string {
  let words = cleanProductName(productName).split(' ').filter(Boolean);
  for (const name of [producerName, brand ?? '']) {
    const tokens = matchKey(name).split(' ').filter(Boolean);
    words = removeSequence(words, tokens);
  }
  while (words.length && /^(champagne|vin|vins|wine|de|du|la|le|-|–|—)$/i.test(matchKey(words[0]) || words[0])) words = words.slice(1);
  while (words.length && /^(de|du|la|le|-|–|—)$/i.test(matchKey(words[words.length - 1]) || words[words.length - 1])) words = words.slice(0, -1);
  const rest = words
    .join(' ')
    .replace(/\s+([,;:.])/g, '$1')
    .replace(/^[\s,;:.–—-]+|[\s,;:–—-]+$/g, '')
    .trim();
  if (!matchKey(rest)) return `${producerName} (cuvée non précisée)`.slice(0, 200);
  const capitalized = rest.charAt(0).toUpperCase() + rest.slice(1);
  return `${producerName} ${capitalized}`.slice(0, 200);
}

const CONTAINMENT_STOP = new Set(['champagne', 'brut', 'de', 'du', 'des', 'la', 'le', 'les', 'et', 'd', 'l', 'aoc', 'aop']);

/**
 * Cuvée existante du même producteur dont TOUS les mots distinctifs (nom ou
 * alias, hors producteur) figurent dans le nom du produit ; la plus précise
 * l'emporte, une égalité reste ambiguë (aucun rattachement).
 */
export function containedCandidate<T extends { wineId: string; name: string; aliases: string[] }>(
  producerName: string,
  productLabels: string[],
  candidates: T[],
): T | null {
  const producerTokens = new Set(matchKey(producerName).split(' '));
  const productTokens = new Set(productLabels.flatMap((label) => matchKey(label).split(' ')).filter(Boolean));
  let best: { entry: T; size: number } | null = null;
  let tie = false;
  for (const entry of candidates) {
    let entrySize = 0;
    for (const label of [entry.name, ...entry.aliases]) {
      const distinctive = matchKey(label)
        .split(' ')
        .filter((token) => token && !producerTokens.has(token) && !CONTAINMENT_STOP.has(token));
      if (distinctive.length && distinctive.every((token) => productTokens.has(token))) entrySize = Math.max(entrySize, distinctive.length);
    }
    if (entrySize === 0) continue;
    if (!best || entrySize > best.size) {
      best = { entry, size: entrySize };
      tie = false;
    } else if (entrySize === best.size && best.entry.wineId !== entry.wineId) {
      tie = true;
    }
  }
  return best && !tie ? best.entry : null;
}
