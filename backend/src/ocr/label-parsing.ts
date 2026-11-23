import { levenshtein, normalizeLabelText, recognizeAppellation } from '../shared/label-recognition';
import { AgingMention, OriginLevel, QualityTier, Region } from '../shared/types';
import { APPELLATIONS, QUALITY_KEYWORDS } from '../shared/wine-database';
import { BOTTLE_FORMATS } from '../market/market-source.interface';
import { REFERENTIEL_APPELLATIONS } from '../market-data/referentiel.data';
import { regionFromText } from '../market-data/normalize';
import { regionCountry } from '../shared/regions';
import {
  AGING_PATTERNS,
  NON_VINTAGE_YEAR,
  ORIGIN_LEVEL_PATTERNS,
  SPANISH_DENOMINATIONS,
  SPANISH_LEGAL_MENTIONS,
  SPANISH_NAME_JOINERS,
  SPANISH_PRODUCER_KEYWORDS,
  VINTAGE_ANCHORS,
} from './spanish-vocabulary';

/**
 * Analyse du texte OCR d'une étiquette, ligne par ligne. Les contre-étiquettes
 * contiennent des phrases descriptives (« Un grand cru des Côtes-du-Rhône… »)
 * qui ne doivent pas être lues comme une appellation ou une mention de qualité :
 * seules les lignes courtes, typographiées comme des titres, font foi.
 */

/** Fusionne plusieurs passes OCR : lignes uniques, ordre de la première apparition. */
export function mergeOcrTexts(texts: string[]): string {
  const seen = new Set<string>();
  const lines: string[] = [];
  for (const text of texts) {
    for (const raw of text.split('\n')) {
      const line = raw.trim();
      const key = normalizeLabelText(line);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      lines.push(line);
    }
  }
  return lines.join('\n');
}

export function splitLines(text: string): string[] {
  return text.split('\n').map((line) => line.trim()).filter(Boolean);
}

/** Phrase de description (6 mots ou plus) plutôt que mention d'étiquette. */
export function isSentenceLine(line: string): boolean {
  return normalizeLabelText(line).split(' ').filter((word) => word.length > 1).length >= 6;
}

/** Mentions légales et génériques françaises qui ne nomment jamais le producteur. */
const GENERIC_LINE =
  /appellation|origine|controlee|protegee|mis(e)? en bouteille|produit de|product of|contient|contains|sulfite|sulphite|bottled by|estate bottled|grand vin|vin (rouge|blanc|rose)|red wine|white wine|\bvol\b|\bcl\b|\bml\b|propriete|recoltant|negociant|imprime|\blot\b|www|http/;

/** Ligne légale ou générique (française ou espagnole), texte déjà normalisé. */
export function isLegalLine(normalized: string): boolean {
  return GENERIC_LINE.test(normalized) || SPANISH_LEGAL_MENTIONS.some((pattern) => pattern.test(normalized));
}

const FRENCH_PRODUCER_KEYWORDS = ['chateau', 'domaine', 'clos', 'maison', 'mas', 'terre', 'terres', 'cuvee', 'cave', 'caves', 'famille', 'vignoble', 'vignobles', 'tenuta'];
const PRODUCER_KEYWORDS = new RegExp(`\\b(${[...FRENCH_PRODUCER_KEYWORDS, ...SPANISH_PRODUCER_KEYWORDS].join('|')})\\b`);

/** Mots d'une lettre admis dans un nom : élisions françaises et conjonctions « y » / « i ». */
const ONE_LETTER_WORDS = new Set(['d', 'l', 'a', ...SPANISH_NAME_JOINERS]);

function compact(value: string): string {
  return normalizeLabelText(value).replace(/ /g, '');
}

/**
 * Distance minimale entre `needle` et une sous-chaîne de `haystack` de
 * longueur voisine : tolère les espaces et lettres mal lus au milieu d'un nom
 * calligraphié (« Saint-F oseph », « Saint- Josep » → saintjoseph).
 */
export function bestSubstringDistance(needle: string, haystack: string): number {
  let best = Number.POSITIVE_INFINITY;
  for (let size = needle.length - 1; size <= needle.length + 1; size += 1) {
    if (size <= 0 || size > haystack.length) continue;
    for (let start = 0; start + size <= haystack.length; start += 1) {
      const distance = levenshtein(needle, haystack.slice(start, start + size));
      if (distance < best) best = distance;
      if (best === 0) return 0;
    }
  }
  return best;
}

// ─── Appellations ────────────────────────────────────────────────────────────

export interface AppellationInfo {
  name: string;
  region: Region;
  country: string;
  level: OriginLevel | null;
}

/** Niveau d'origine d'une désignation du référentiel (`AOC Grand Cru` → AOP, `DOQ` → DOCa). */
function levelOfDesignation(designation: string | null): OriginLevel | null {
  if (!designation) return null;
  if (/^AOC|^AOP/.test(designation)) return 'AOP';
  if (designation === 'DOCa' || designation === 'DOQ') return 'DOCa';
  if (designation === 'DO') return 'DO';
  if (designation === 'IGP' || designation === 'Vino de la Tierra') return 'IGP';
  return null;
}

/**
 * Vocabulaire des appellations lues sur l'étiquette, par priorité :
 * appellations du référentiel du marché (#209), appellations espagnoles (DO,
 * DOCa, IGP), puis appellations de `wine-database` que le référentiel ne
 * couvre pas encore (AOC françaises, DO espagnoles de #197). Le premier venu
 * l'emporte pour un même nom.
 *
 * Une DO espagnole prend sa région de la taxonomie (#197) : Rioja, Toro…, à
 * défaut « EspagneAutre » (Rueda, Navarra…), jamais « Autre ».
 */
const APPELLATION_VOCABULARY: AppellationInfo[] = [
  ...REFERENTIEL_APPELLATIONS.map((row) => ({ name: row.name, region: row.region as Region, country: row.country, level: levelOfDesignation(row.designation) })),
  ...SPANISH_DENOMINATIONS.map((denomination) => ({ name: denomination.name, region: regionFromText(denomination.name, 'ES'), country: 'ES', level: denomination.level })),
  ...Object.entries(APPELLATIONS).map(([name, data]) => {
    const country = regionCountry(data.region) ?? 'FR';
    return { name, region: data.region, country, level: country === 'FR' ? ('AOP' as OriginLevel) : null };
  }),
];
const APPELLATION_BY_KEY = new Map<string, AppellationInfo>();
for (const entry of APPELLATION_VOCABULARY) {
  const key = normalizeLabelText(entry.name);
  const known = APPELLATION_BY_KEY.get(key);
  // Référentiel prioritaire ; le niveau espagnol complète une désignation non mappée.
  if (!known) APPELLATION_BY_KEY.set(key, entry);
  else if (!known.level && entry.level) APPELLATION_BY_KEY.set(key, { ...known, level: entry.level });
}
const APPELLATION_NAMES = [...APPELLATION_BY_KEY.values()].map((entry) => entry.name);
const APPELLATIONS_BY_LENGTH = [...APPELLATION_NAMES].sort((a, b) => b.length - a.length);

/** Région, pays et niveau d'origine d'une appellation connue. */
export function appellationInfo(name: string | null | undefined): AppellationInfo | null {
  if (!name) return null;
  return APPELLATION_BY_KEY.get(normalizeLabelText(name)) ?? null;
}

/** Appellation dans une ligne courte, exacte ou approchée (noms de 8 lettres et plus). */
function appellationInLine(line: string): { name: string; ratio: number } | null {
  const exact = recognizeAppellation(line, APPELLATION_NAMES);
  if (exact) return { name: exact, ratio: 0 };
  const letters = compact(line);
  let best: { name: string; ratio: number } | null = null;
  for (const name of APPELLATIONS_BY_LENGTH) {
    const needle = compact(name);
    if (needle.length < 8 || letters.length < needle.length - 2) continue;
    const ratio = bestSubstringDistance(needle, letters) / needle.length;
    if (ratio <= 0.2 && (!best || ratio < best.ratio)) best = { name, ratio };
  }
  return best;
}

/**
 * Appellation de l'étiquette, par ordre de fiabilité : mention
 * « Appellation X Contrôlée/Protégée » ou « Denominación de Origen (Calificada) X »,
 * puis titre court, puis — en dernier recours — une appellation citée dans une phrase.
 */
export function detectAppellation(lines: string[]): string | null {
  for (const line of lines) {
    const normalized = normalizeLabelText(line);
    const french = normalized.match(/appellation ([a-z ]+?) (controlee|protegee)/);
    if (french && !/^d origine$/.test(french[1])) {
      const found = recognizeAppellation(french[1], APPELLATION_NAMES);
      if (found) return found;
    }
    const spanish = normalized.match(/(?:denominacion de origen(?: calificada| protegida)?|denominacio d origen(?: qualificada)?|\bd o(?: ca| q)?\b|\bdoca\b|\bdoq\b)\s+([a-z ]{3,40})/);
    if (spanish) {
      const found = recognizeAppellation(spanish[1], APPELLATION_NAMES);
      if (found) return found;
    }
  }
  let best: { name: string; ratio: number } | null = null;
  for (const line of lines) {
    if (isSentenceLine(line)) continue;
    const found = appellationInLine(line);
    if (found && (!best || found.ratio < best.ratio)) best = found;
    if (best?.ratio === 0) break;
  }
  if (best) return best.name;
  for (const line of lines) {
    const found = recognizeAppellation(line, APPELLATION_NAMES);
    if (found) return found;
  }
  return null;
}

// ─── Mentions ────────────────────────────────────────────────────────────────

/** Mention de qualité (« Grand Cru Classé »…) dans une ligne courte uniquement. */
export function detectQuality(lines: string[]): QualityTier {
  const keywords = Object.keys(QUALITY_KEYWORDS).sort((a, b) => b.length - a.length);
  for (const line of lines) {
    if (isSentenceLine(line)) continue;
    const normalized = normalizeLabelText(line);
    const keyword = keywords.find((candidate) => normalized.includes(normalizeLabelText(candidate)));
    if (keyword) return QUALITY_KEYWORDS[keyword];
  }
  return 'Inconnu';
}

/** Mention de vieillissement espagnole (« Gran Reserva »…) dans une ligne courte. */
export function detectAgingMention(lines: string[]): AgingMention | null {
  for (const [pattern, mention] of AGING_PATTERNS) {
    for (const line of lines) {
      if (isSentenceLine(line)) continue;
      if (pattern.test(normalizeLabelText(line))) return mention;
    }
  }
  return null;
}

/**
 * Niveau d'origine : mention explicite (« Denominación de Origen Calificada »,
 * « D.O. », « Vino de Pago »…) sinon celui de l'appellation reconnue
 * (Rioja → DOCa).
 */
export function detectOriginLevel(lines: string[], appellation: string | null): OriginLevel | null {
  const text = lines.map(normalizeLabelText).join('\n');
  for (const [pattern, level] of ORIGIN_LEVEL_PATTERNS) {
    if (pattern.test(text)) {
      // « D.O. » sur une étiquette de Rioja ou du Priorat : la DOCa prime.
      const known = appellationInfo(appellation)?.level;
      return level === 'DO' && known === 'DOCa' ? 'DOCa' : level;
    }
  }
  return appellationInfo(appellation)?.level ?? null;
}

// ─── Millésime ───────────────────────────────────────────────────────────────

/**
 * Millésime : l'année ancrée sur « Cosecha », « Añada », « Vendimia »
 * (« FUNDADA EN 1970 … COSECHA 2015 » → 2015), sinon la première année
 * plausible qui n'est pas une date de fondation (« desde 1890 »).
 */
export function detectVintage(text: string, now: Date = new Date()): number | null {
  const normalized = text.split('\n').map(normalizeLabelText).join('\n');
  const maxYear = now.getUTCFullYear();
  const plausible = (year: number) => year >= 1900 && year <= maxYear;

  const anchored = normalized.match(VINTAGE_ANCHORS);
  if (anchored && plausible(Number(anchored[2]))) return Number(anchored[2]);

  const excluded = new Set<number>();
  for (const match of normalized.matchAll(NON_VINTAGE_YEAR)) excluded.add(Number(match[2]));
  for (const match of normalized.matchAll(/\b((?:19|20)\d{2})\b/g)) {
    const year = Number(match[1]);
    if (plausible(year) && !excluded.has(year)) return year;
  }
  return null;
}

// ─── Format ──────────────────────────────────────────────────────────────────

/** Contenances standard et format du moteur de cote (équivalents 75 cl dans `BOTTLE_FORMATS`). */
const FORMAT_BY_VOLUME_ML: Record<number, keyof typeof BOTTLE_FORMATS> = {
  375: 'demi-bouteille',
  750: 'bouteille',
  1500: 'magnum',
  3000: 'double-magnum',
  4500: 'jeroboam',
  6000: 'imperiale',
};

export interface DetectedFormat {
  format: keyof typeof BOTTLE_FORMATS | null;
  volumeMl: number;
}

/** Contenance d'un format du moteur de cote (`magnum` → 1500 ml), null s'il est inconnu. */
export function volumeForFormat(format: string): number | null {
  const entry = Object.entries(FORMAT_BY_VOLUME_ML).find(([, name]) => name === format);
  return entry ? Number(entry[0]) : null;
}

/** Format du moteur de cote pour une contenance, null si elle n'est pas standard. */
export function formatForVolume(volumeMl: number): keyof typeof BOTTLE_FORMATS | null {
  return FORMAT_BY_VOLUME_ML[Math.round(volumeMl)] ?? null;
}

/**
 * Contenance lue : « 75 cl », « 750 ml », « 1,5 L », « 150 cl », « Magnum »,
 * « Media botella »… Plusieurs contenances différentes : null (ambigu).
 */
export function detectFormat(text: string): DetectedFormat | null {
  const volumes = new Set<number>();
  const pattern = /(\d{1,4}(?:[.,]\d{1,3})?)\s*(cl|ml|l|lt|ltr|litros?|litres?|liters?)(?![a-z])/gi;
  for (const match of text.matchAll(pattern)) {
    const value = Number(match[1].replace(',', '.'));
    const unit = match[2].toLowerCase();
    const ml = unit === 'cl' ? value * 10 : unit === 'ml' ? value : value * 1000;
    if (Number.isFinite(ml) && ml >= 100 && ml <= 30000) volumes.add(Math.round(ml));
  }
  const normalized = normalizeLabelText(text);
  if (/\b(double|doble) magnum\b/.test(normalized)) volumes.add(3000);
  else if (/\bmagnum\b/.test(normalized)) volumes.add(1500);
  if (/\b(demi bouteille|media botella|half bottle)\b/.test(normalized)) volumes.add(375);
  if (volumes.size !== 1) return null;
  const [volumeMl] = [...volumes];
  return { format: formatForVolume(volumeMl), volumeMl };
}

// ─── Producteur ──────────────────────────────────────────────────────────────

/** Ligne faite uniquement de mentions (« GRAN RESERVA », « Vino Tinto Crianza ») : jamais un nom. */
const MENTION_WORDS =
  /\b(gran|grand|grande|reserva|reserve|crianza|roble|joven|cosecha|anada|vendimia|cru|classe|premier|vin|vino|tinto|blanco|rosado|rouge|blanc|brut|extra|seco|dulce|especial|seleccion|selection|millesime|vintage)\b/g;
function isMentionOnly(normalized: string): boolean {
  return normalized.replace(MENTION_WORDS, ' ').replace(/\b\d+\b/g, ' ').replace(/\s+/g, '').length < 3;
}

/**
 * Nom du producteur ou de la cuvée : la première ligne qui ressemble à un
 * titre (2 à 6 mots lisibles, majoritairement des lettres), hors mentions
 * légales et hors appellation. Les mots-clés « Château », « Bodegas »… priment.
 */
export function pickDomainLine(lines: string[], appellation: string | null): string | null {
  const appellationKey = appellation ? compact(appellation) : null;
  let best: { line: string; score: number } | null = null;
  lines.forEach((raw, index) => {
    const line = raw.replace(/[|“”"«»_~—–]+/g, ' ').replace(/\s+/g, ' ').trim();
    const normalized = normalizeLabelText(line);
    const words = normalized.split(' ').filter(Boolean);
    if (words.length < 2 || words.length > 6 || normalized.length < 6 || normalized.length > 45) return;
    if (words.some((word) => word.length === 1 && !ONE_LETTER_WORDS.has(word))) return;
    const letters = line.replace(/[^\p{L}]/gu, '').length;
    if (letters / line.replace(/\s/g, '').length < 0.85) return;
    if (isLegalLine(normalized) || isSentenceLine(line) || isMentionOnly(normalized)) return;
    if (appellationKey && bestSubstringDistance(appellationKey, compact(line)) / appellationKey.length <= 0.25) return;
    const score = (PRODUCER_KEYWORDS.test(normalized) ? 2 : 0) + (line === line.toUpperCase() ? 1 : 0) - index * 0.01;
    if (!best || score > best.score) best = { line, score };
  });
  if (!best) return null;
  return toTitleCase((best as { line: string }).line);
}

/**
 * Producteur lu sans référentiel : ligne courte portant un mot-clé
 * (« Château… », « Bodegas y Viñedos… »), sinon la ligne-titre la plus
 * probable. Jamais une phrase ni une mention légale (« Contiene sulfitos »).
 */
export function detectProducerLine(lines: string[], appellation: string | null): string | null {
  for (const raw of lines) {
    const line = raw.replace(/\s+/g, ' ').trim();
    const normalized = normalizeLabelText(line);
    const words = normalized.split(' ').filter(Boolean);
    if (words.length < 2 || words.length > 6 || isLegalLine(normalized) || isSentenceLine(line)) continue;
    const keyword = normalized.match(PRODUCER_KEYWORDS);
    if (!keyword) continue;
    // Le nom commence au mot-clé : « Gran Vino de Bodegas Muga » → « Bodegas Muga ».
    const tokens = line.split(' ');
    const start = Math.max(0, tokens.findIndex((token) => normalizeLabelText(token).split(' ').includes(keyword[1])));
    const name = tokens.slice(start).join(' ').replace(/[^\p{L}\p{N}'’ -]+/gu, ' ').replace(/\s+/g, ' ').trim();
    if (name.split(' ').length >= 2 && name.length <= 45) return toTitleCase(name);
  }
  return pickDomainLine(lines, appellation);
}

/** « TERRE DE SCHISTES » → « Terre de Schistes » ; « BODEGAS Y VIÑEDOS » → « Bodegas y Viñedos ». */
export function toTitleCase(value: string): string {
  const minor = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'et', 'en', 'sur', 'aux', 'del', 'los', 'las', 'el', ...SPANISH_NAME_JOINERS]);
  const capitalize = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);
  return value
    .toLowerCase()
    .split(' ')
    .map((word, index) => {
      const elided = word.match(/^([dl])['’](.+)$/);
      if (elided) return `${elided[1]}'${capitalize(elided[2])}`;
      return index > 0 && minor.has(word) ? word : capitalize(word);
    })
    .join(' ');
}
