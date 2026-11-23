import { slugify } from '../market-data/normalize';
import { REFERENTIEL_WINES, type ReferentielWine } from '../market-data/referentiel.data';
import { Region } from './types';
import { APPELLATIONS } from './wine-database';

/** Normalisation : minuscules, sans accents, espaces uniformisés. */
export function normalizeLabelText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Distance de Levenshtein classique (itérative, deux lignes). */
export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(
        previous[j] + 1,
        current[j - 1] + 1,
        previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    previous = current;
  }
  return previous[b.length];
}

/**
 * Meilleure fenêtre de mots du texte pour `needle`. `maxDistance` écarte sans
 * calcul les fenêtres dont la longueur diffère trop (la distance ne peut pas
 * être inférieure à l'écart de longueur).
 */
function bestWindow(
  needle: string,
  haystackWords: string[],
  maxDistance = Number.POSITIVE_INFINITY,
  sameFirstLetter = false,
): { distance: number; window: string } {
  const windowSize = needle.split(' ').length;
  if (haystackWords.length < windowSize) {
    const window = haystackWords.join(' ');
    return { distance: levenshtein(needle, window), window };
  }
  let best = { distance: Number.POSITIVE_INFINITY, window: '' };
  for (let i = 0; i + windowSize <= haystackWords.length; i++) {
    const window = haystackWords.slice(i, i + windowSize).join(' ');
    if (Math.abs(window.length - needle.length) > maxDistance) continue;
    if (sameFirstLetter && window[0] !== needle[0]) continue;
    const distance = levenshtein(needle, window);
    if (distance < best.distance) best = { distance, window };
    if (best.distance === 0) break;
  }
  return best;
}

function bestWindowDistance(needle: string, haystackWords: string[]): number {
  return bestWindow(needle, haystackWords).distance;
}

// ─── Index de reconnaissance construit depuis le référentiel (#209) ─────────

/**
 * Erreurs OCR tolérées selon la longueur du nom (lettres, espaces exclus) :
 * aucune jusqu'à 5 lettres (« Salon », « Krug », « Alión » : exacts
 * seulement, « RIO JALON » ne devient jamais Salon), 1 de 6 à 8, 2 de 9 à 13,
 * 3 au-delà. Seuils provisoires, calibrés sur le corpus synthétique
 * (docs/scan.md) en attendant les photos réelles (#86).
 */
export function fuzzyTolerance(letters: number): number {
  if (letters <= 5) return 0;
  if (letters <= 8) return 1;
  if (letters <= 13) return 2;
  return 3;
}

/** Vin du référentiel tel que l'index le connaît. `wineId` = slug du référentiel (`wines.slug`). */
export interface IndexedWine {
  wineId: string;
  name: string;
  producer: string;
  appellation: string | null;
  region: Region;
  country: string;
  wineType: string;
  classification: string | null;
}

export type TermKind = 'cuvee' | 'producteur';

interface IndexTerm {
  key: string;
  letters: number;
  words: number;
  kind: TermKind;
  wineIds: string[];
}

export interface RecognitionIndex {
  wines: Map<string, IndexedWine>;
  /** Cuvées de chaque producteur (clé : nom normalisé). */
  byProducer: Map<string, IndexedWine[]>;
  terms: IndexTerm[];
}

/**
 * Index des noms reconnaissables : nom de chaque cuvée, ses libellés usuels
 * (`aliases`) et le nom de son producteur. Remplace les listes françaises
 * `KNOWN_DOMAINS` du scan : les vins espagnols, italiens, américains… du
 * référentiel sont reconnus au même titre.
 */
export function buildRecognitionIndex(source: readonly ReferentielWine[] = REFERENTIEL_WINES): RecognitionIndex {
  const wines = new Map<string, IndexedWine>();
  const byProducer = new Map<string, IndexedWine[]>();
  const terms = new Map<string, IndexTerm>();

  const addTerm = (label: string, kind: TermKind, wineId: string) => {
    const key = normalizeLabelText(label);
    if (!key) return;
    const id = `${kind}:${key}`;
    const term = terms.get(id) ?? { key, letters: key.replace(/ /g, '').length, words: key.split(' ').length, kind, wineIds: [] };
    if (!term.wineIds.includes(wineId)) term.wineIds.push(wineId);
    terms.set(id, term);
  };

  for (const row of source) {
    const wine: IndexedWine = {
      wineId: slugify(row.name),
      name: row.name,
      producer: row.producer,
      appellation: row.appellation,
      region: row.region,
      country: row.country,
      wineType: row.wineType,
      classification: row.classification,
    };
    if (wines.has(wine.wineId)) continue;
    wines.set(wine.wineId, wine);
    const producerKey = normalizeLabelText(row.producer);
    byProducer.set(producerKey, [...(byProducer.get(producerKey) ?? []), wine]);
    addTerm(row.name, 'cuvee', wine.wineId);
    for (const alias of row.aliases) addTerm(alias, 'cuvee', wine.wineId);
    addTerm(row.producer, 'producteur', wine.wineId);
  }
  return { wines, byProducer, terms: [...terms.values()] };
}

let defaultIndex: RecognitionIndex | null = null;

/** Index du référentiel embarqué (construit une fois). */
export function referentielIndex(): RecognitionIndex {
  defaultIndex ??= buildRecognitionIndex();
  return defaultIndex;
}

export interface TermMatch {
  kind: TermKind;
  /** Libellé normalisé reconnu (nom, alias ou producteur). */
  term: string;
  words: number;
  letters: number;
  wineIds: string[];
  match: 'exacte' | 'approchee';
  distance: number;
  /** distance / lettres du libellé (0 = identique). */
  ratio: number;
  /** Libellé lu seulement dans un nom composé plus long (« Latour-Martillac »). */
  compound?: boolean;
}

/** Normalisation qui conserve les traits d'union (noms composés). */
function keepHyphens(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Vrai si chaque occurrence du libellé est soudée par un trait d'union à un autre mot. */
function isOnlyInCompoundName(key: string, hyphenated: string): boolean {
  const pattern = new RegExp(`(^|[^a-z0-9])(${key.split(' ').join('[ -]')})(?=$|[^a-z0-9])`, 'g');
  let sawAny = false;
  for (const match of hyphenated.matchAll(pattern)) {
    sawAny = true;
    const start = (match.index ?? 0) + match[1].length;
    const end = start + match[2].length;
    const before = hyphenated.slice(Math.max(0, start - 2), start);
    const after = hyphenated.slice(end, end + 2);
    const joinedBefore = /[a-z0-9]-$/.test(before);
    const joinedAfter = /^-[a-z0-9]/.test(after);
    if (!joinedBefore && !joinedAfter) return false;
  }
  return sawAny;
}

/**
 * Libellés de l'index présents dans le texte : correspondance exacte sur des
 * mots entiers, sinon approchée par fenêtre glissante avec une tolérance
 * proportionnelle à la longueur (`fuzzyTolerance`) et la même première
 * lettre. Les libellés contenus dans un libellé plus long également reconnu
 * sont écartés (« Pingus » dans « Flor de Pingus », « Vega Sicilia Único »
 * dans « … Único Reserva Especial »).
 */
export function matchTerms(rawText: string, index: RecognitionIndex = referentielIndex()): TermMatch[] {
  const text = normalizeLabelText(rawText);
  if (!text) return [];
  const padded = ` ${text} `;
  const words = text.split(' ');
  const found: TermMatch[] = [];

  const hyphenated = keepHyphens(rawText);
  for (const term of index.terms) {
    if (padded.includes(` ${term.key} `)) {
      // « Château Latour-Martillac », « La Fleur-Pétrus » : le nom connu n'est
      // qu'une partie d'un autre nom composé, jamais une lecture exacte.
      const extended = isOnlyInCompoundName(term.key, hyphenated);
      found.push({
        kind: term.kind,
        term: term.key,
        words: term.words,
        letters: term.letters,
        wineIds: term.wineIds,
        match: extended ? 'approchee' : 'exacte',
        distance: 0,
        ratio: 0,
        ...(extended ? { compound: true } : {}),
      });
      continue;
    }
    const tolerance = fuzzyTolerance(term.letters);
    if (tolerance === 0 || words.length < term.words) continue;
    const { distance } = bestWindow(term.key, words, tolerance, true);
    if (distance > 0 && distance <= tolerance) {
      found.push({ kind: term.kind, term: term.key, words: term.words, letters: term.letters, wineIds: term.wineIds, match: 'approchee', distance, ratio: Number((distance / term.letters).toFixed(3)) });
    }
  }

  // Seul un nom de cuvée plus long « explique » un libellé plus court : le nom
  // d'un producteur n'efface pas la cuvée qu'il contient (« Alión » dans
  // « Bodegas y Viñedos Alión »).
  const longerCuvees = found.filter((m) => m.match === 'exacte' && m.kind === 'cuvee').map((m) => ` ${m.term} `);
  return found.filter((m) => {
    if (m.match !== 'exacte') return true;
    const key = ` ${m.term} `;
    return !longerCuvees.some((other) => other !== key && other.includes(key));
  });
}

/**
 * Appellation reconnue dans le texte (exacte puis approchée, plus stricte).
 * La correspondance exacte porte sur des mots entiers : « Cava » n'est pas
 * lu dans « excavación », ni « Toro » dans « Torosa ».
 */
export function recognizeAppellation(rawText: string, names: readonly string[] = Object.keys(APPELLATIONS)): string | null {
  const text = normalizeLabelText(rawText);
  if (!text) return null;
  const padded = ` ${text} `;
  const textWords = text.split(' ');

  // Les appellations les plus longues d'abord (« Saint-Emilion Grand Cru »
  // avant « Saint-Emilion »).
  const sorted = [...names].sort((a, b) => b.length - a.length);

  for (const appellation of sorted) {
    if (padded.includes(` ${normalizeLabelText(appellation)} `)) {
      return appellation;
    }
  }

  let bestName: string | null = null;
  let bestRatio = 0.16; // plus strict que les domaines : noms plus courts
  for (const appellation of sorted) {
    const normalized = normalizeLabelText(appellation);
    if (normalized.length < 6) continue; // trop court pour du flou fiable
    const distance = bestWindowDistance(normalized, textWords);
    const ratio = distance / normalized.length;
    if (ratio < bestRatio) {
      bestRatio = ratio;
      bestName = appellation;
    }
  }
  return bestName;
}
