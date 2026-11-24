import { normalizeWineName } from '../market/wine-name';
import { FORMAT_VOLUMES_ML, formatFromVolume, type BottleFormatName } from '../shared/eligibility';
import type { ObservationKind, WineTypeCode } from './contract';
import { REGION_INFO } from '../shared/regions';
import { WINE_REGIONS, type WineRegionCode } from './types';

export { normalizeWineName };

export const OBSERVATION_KINDS: readonly ObservationKind[] = [
  'enchere_marteau',
  'enchere_frais_inclus',
  'transaction_bourse',
  'offre_bourse',
  'demande_bourse',
  'prix_marchand',
  'annonce_marketplace',
  'vente_marketplace',
  'vente_plateforme',
];

export const WINE_TYPE_CODES: readonly WineTypeCode[] = [
  'vin_rouge',
  'vin_blanc',
  'vin_rose',
  'vin_liquoreux',
  'vin_effervescent',
  'champagne',
  'vin_mute',
];

/** Abréviations fréquentes des catalogues de ventes (« Ch. », « Dom. », « DRC »). */
const ABBREVIATIONS: [RegExp, string][] = [
  [/\b(ch|chat|chateau)\b/g, 'chateau'],
  [/\b(dom|dne)\b/g, 'domaine'],
  [/\bdrc\b/g, 'domaine de la romanee conti'],
  [/\bst\b/g, 'saint'],
  [/\bste\b/g, 'sainte'],
  [/\b1er\b/g, 'premier'],
  [/\bgc\b/g, 'grand cru'],
];

/**
 * Clé d'appariement : normalisation SQL (`normalize_wine_name`), abréviations
 * développées, sans millésime ni format parasites dans le libellé.
 */
export function matchKey(value: string): string {
  let key = normalizeWineName(value.replace(/[-'’]/g, ' '));
  for (const [pattern, replacement] of ABBREVIATIONS) key = key.replace(pattern, replacement);
  return key
    .replace(/\b(18|19|20)\d{2}\b/g, ' ')
    .replace(/\b(75|150|300|37 5|375)\s?cl\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Millésime normalisé (« 2015 », « NV ») ou null s'il est absent / impossible. */
export function parseVintage(value: unknown, now: Date = new Date()): string | null {
  if (value === null || value === undefined) return null;
  const text = String(value).trim().toUpperCase();
  if (/^(NV|N\.V\.|NM|SA|SANS ANNEE|NON MILLESIME|MV)$/.test(text)) return 'NV';
  if (!/^\d{4}$/.test(text)) return null;
  const year = Number(text);
  return year >= 1800 && year <= now.getUTCFullYear() ? text : null;
}

/** Premier millésime plausible présent dans un libellé (« Margaux 2015 x6 »). */
export function vintageFromTitle(title: string, now: Date = new Date()): string | null {
  for (const match of title.matchAll(/\b(18|19|20)\d{2}\b/g)) {
    const vintage = parseVintage(match[0], now);
    if (vintage) return vintage;
  }
  return /\b(nv|n\.v\.|non[- ]vintage|sans ann[ée]e|brut sans ann)/i.test(title) ? 'NV' : null;
}

const FORMAT_ALIASES: [RegExp, BottleFormatName][] = [
  [/\b(imperiale|imperial)\b/, 'imperiale'],
  [/\b(mathusalem|methuselah)\b/, 'mathusalem'],
  [/\brehoboam\b/, 'rehoboam'],
  [/\bjeroboam\b/, 'jeroboam'],
  [/\b(double magnum|doublemagnum|doble magnum)\b/, 'double-magnum'],
  [/\bmagnum\b/, 'magnum'],
  [/\b(demi bouteille|demibouteille|half bottle|halfbottle|demie|media botella)\b/, 'demi-bouteille'],
  [/\b(bouteille|bottle|btl|bt|botella)\b/, 'bouteille'],
];

/** Format normalisé depuis un libellé libre (« Magnum », « mágnum », « botella », « 150cl », « 1,5 L »). */
export function parseFormat(value: string | null | undefined): BottleFormatName | null {
  if (!value) return null;
  const text = normalizeWineName(value.replace(/[-_]/g, ' '));
  const exact = (Object.keys(FORMAT_VOLUMES_ML) as BottleFormatName[]).find((name) => name === value.trim().toLowerCase());
  if (exact) return exact;
  for (const [pattern, format] of FORMAT_ALIASES) if (pattern.test(text)) return format;
  const volume = parseVolumeMl(value);
  return volume ? formatFromVolume(volume) : null;
}

/** Volume en millilitres depuis « 75cl », « 1.5L », « 1,5 l », « 750 ml ». */
export function parseVolumeMl(value: string | null | undefined): number | null {
  if (!value) return null;
  const match = value.toLowerCase().replace(',', '.').match(/(\d+(?:\.\d+)?)\s*(ml|cl|l|ltr|litre|liter)s?\b/);
  if (!match) return null;
  const amount = Number(match[1]);
  const unit = match[2];
  const ml = unit === 'ml' ? amount : unit === 'cl' ? amount * 10 : amount * 1000;
  return ml >= 187 && ml <= 30_000 ? Math.round(ml) : null;
}

/**
 * Nombre de bouteilles d'un lot annoncé dans un titre (« x6 », « 6 bouteilles »,
 * « caisse de 12 », « 6 botellas », « caja de 6 »).
 */
export function lotQuantityFromTitle(title: string): number {
  const text = title.toLowerCase();
  const patterns = [
    /\b(?:x|×)\s?(\d{1,3})\b/,
    /\b(\d{1,3})\s?(?:x|×)\s?(?:75|150|37[.,]5)\s?cl\b/,
    /\b(\d{1,3})\s?(?:bouteilles|bottles|btls|bts|botellas)\b/,
    /\b(?:lot|caisse|case|carton|owc|cb|caja|lote)\s(?:de|of)\s(\d{1,3})\b/,
  ];
  for (const pattern of patterns) {
    const match = text.match(pattern);
    const quantity = match ? Number(match[1]) : NaN;
    if (Number.isInteger(quantity) && quantity >= 2 && quantity <= 120) return quantity;
  }
  return 1;
}

/**
 * Part des mots significatifs du nom de vin présents dans un libellé
 * d'annonce (0..1). Sert à confirmer qu'une annonce trouvée par recherche
 * concerne bien le vin suivi — jamais à créer un vin.
 */
export function titleMatchConfidence(wineName: string, title: string): number {
  const stop = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'et', 'd', 'l', 'chateau', 'domaine', 'grand', 'cru', 'vin', 'wine']);
  const wanted = matchKey(wineName).split(' ').filter((token) => token.length > 1 && !stop.has(token));
  if (wanted.length === 0) return 0;
  const present = new Set(matchKey(title).split(' '));
  const hits = wanted.filter((token) => present.has(token)).length;
  return Math.round((hits / wanted.length) * 1000) / 1000;
}

export function normalizeCurrency(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const code = value.trim().toUpperCase();
  const symbols: Record<string, string> = { '€': 'EUR', $: 'USD', 'US$': 'USD', '£': 'GBP', 'HK$': 'HKD', 'CHF ': 'CHF' };
  const resolved = symbols[code] ?? code;
  return /^[A-Z]{3}$/.test(resolved) ? resolved : null;
}

export function normalizeCountry(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const code = value.trim().toUpperCase();
  if (code === 'UK') return 'GB';
  return /^[A-Z]{2}$/.test(code) ? code : (COUNTRY_NAMES[normalizeWineName(value)] ?? null);
}

/**
 * Noms de pays usuels (anglais / français / espagnol) → ISO 3166-1 alpha-2.
 * Clés déjà normalisées (`normalizeWineName` : minuscules, sans accents).
 */
const COUNTRY_NAMES: Record<string, string> = {
  france: 'FR',
  francia: 'FR',
  italy: 'IT',
  italie: 'IT',
  italia: 'IT',
  spain: 'ES',
  espagne: 'ES',
  espana: 'ES',
  portugal: 'PT',
  germany: 'DE',
  allemagne: 'DE',
  alemania: 'DE',
  austria: 'AT',
  autriche: 'AT',
  switzerland: 'CH',
  suisse: 'CH',
  hungary: 'HU',
  hongrie: 'HU',
  greece: 'GR',
  grece: 'GR',
  'united states': 'US',
  usa: 'US',
  'etats unis': 'US',
  'estados unidos': 'US',
  'united kingdom': 'GB',
  england: 'GB',
  angleterre: 'GB',
  'royaume uni': 'GB',
  'reino unido': 'GB',
  australia: 'AU',
  australie: 'AU',
  'new zealand': 'NZ',
  'nouvelle zelande': 'NZ',
  'south africa': 'ZA',
  'afrique du sud': 'ZA',
  argentina: 'AR',
  argentine: 'AR',
  chile: 'CL',
  chili: 'CL',
  uruguay: 'UY',
  canada: 'CA',
  lebanon: 'LB',
  liban: 'LB',
  israel: 'IL',
  china: 'CN',
  chine: 'CN',
  japan: 'JP',
  japon: 'JP',
  slovenia: 'SI',
  slovenie: 'SI',
  croatia: 'HR',
  croatie: 'HR',
  georgia: 'GE',
  georgie: 'GE',
  romania: 'RO',
  roumanie: 'RO',
  mexico: 'MX',
  mexique: 'MX',
  luxembourg: 'LU',
  belgium: 'BE',
  belgique: 'BE',
  'hong kong': 'HK',
  singapore: 'SG',
  singapour: 'SG',
};

const REGION_HINTS: [RegExp, WineRegionCode][] = [
  // Provence avant Rhône : « Bouches-du-Rhône » est en Provence.
  [/\b(provence|bandol|palette|cassis|bouches du rhone|var|cotes de provence)\b/, 'Provence'],
  [/\b(champagne|reims|epernay|ay|marne|aube|cote des blancs|montagne de reims)\b/, 'Champagne'],
  [/\b(bordeaux|gironde|medoc|pauillac|margaux|saint julien|saint estephe|pessac|graves|pomerol|saint emilion|sauternes|barsac)\b/, 'Bordeaux'],
  [/\b(bourgogne|burgundy|cote d ?or|cote de nuits|cote de beaune|chablis|yonne|saone et loire|maconnais|beaujolais)\b/, 'Bourgogne'],
  [/\b(rhone|vaucluse|drome|ardeche|chateauneuf|hermitage|cote rotie|condrieu|cornas|gigondas)\b/, 'Rhone'],
  [/\b(loire|indre et loire|maine et loire|sancerre|pouilly|vouvray|saumur|anjou|savennieres|touraine|muscadet|chinon)\b/, 'Loire'],
  [/\b(alsace|haut rhin|bas rhin|colmar)\b/, 'Alsace'],
  [/\b(languedoc|roussillon|herault|aude|gard|pyrenees orientales)\b/, 'Languedoc'],
  // Espagne : appellation → région. Les DO de Castille-et-León (Ribera, Toro,
  // Bierzo) avant la mention générique « Castilla y León ».
  [/\brioja\b/, 'Rioja'],
  [/\bribera del duero\b/, 'RiberaDelDuero'],
  [/\b(priorat|priorato)\b/, 'Priorat'],
  [/\btoro\b/, 'Toro'],
  [/\bbierzo\b/, 'Bierzo'],
  [/\bcastilla (y )?leon\b/, 'CastillaYLeon'],
  [/\b(jerez|xeres|sherry|manzanilla|sanlucar de barrameda)\b/, 'Jerez'],
  [/\bcava\b/, 'Cava'],
  [/\bpenedes\b/, 'Penedes'],
  [/\brias baixas\b/, 'RiasBaixas'],
  [/\b(espana|espagne|spain)\b/, 'EspagneAutre'],
];

/**
 * Région du référentiel depuis un libellé libre (région, appellation, département).
 * Avec un pays (ISO alpha-2), seules ses régions sont candidates, et un vin
 * espagnol non reconnu va dans `EspagneAutre`, jamais dans `Autre`.
 */
export function regionFromText(value: string | null | undefined, country?: string | null): WineRegionCode {
  const candidate = (region: WineRegionCode) => !country || REGION_INFO[region].country === country;
  const fallback: WineRegionCode = country === 'ES' ? 'EspagneAutre' : 'Autre';
  if (!value) return fallback;
  const direct = WINE_REGIONS.find((region) => candidate(region) && region.toLowerCase() === value.trim().toLowerCase());
  if (direct) return direct;
  const text = normalizeWineName(value.replace(/[-'’]/g, ' '));
  for (const [pattern, region] of REGION_HINTS) if (candidate(region) && pattern.test(text)) return region;
  return fallback;
}

// « porto » seul : ni l'AOC corse Porto-Vecchio, ni le domaine grec Porto Carras (vins tranquilles).
const FORTIFIED_PATTERN =
  /\b(jerez|xeres|sherry|manzanilla|fino|amontillado|oloroso|palo cortado|porto(?! (vecchio|carras)\b)|madeira|madere|marsala)\b/;

/**
 * Vin muté (fortifié) reconnu à son libellé : Jerez et ses styles (fino,
 * manzanilla, amontillado, oloroso, palo cortado), porto, madère, marsala.
 */
export function looksLikeFortifiedWine(value: string | null | undefined): boolean {
  return !!value && FORTIFIED_PATTERN.test(normalizeWineName(value.replace(/[-'’]/g, ' ')));
}

export function isWineTypeCode(value: unknown): value is WineTypeCode {
  return typeof value === 'string' && (WINE_TYPE_CODES as readonly string[]).includes(value);
}

export function isObservationKind(value: unknown): value is ObservationKind {
  return typeof value === 'string' && (OBSERVATION_KINDS as readonly string[]).includes(value);
}

/** Jour UTC (YYYY-MM-DD) d'une date ISO, ou null si invalide. */
export function isoDay(value: string | Date): string | null {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Slug identique à la fonction SQL `public.slugify`. */
export function slugify(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
