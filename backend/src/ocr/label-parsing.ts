import { levenshtein, normalizeLabelText, recognizeAppellation } from '../shared/label-recognition';
import { QualityTier } from '../shared/types';
import { APPELLATIONS, QUALITY_KEYWORDS } from '../shared/wine-database';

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

/** Mentions légales et génériques qui ne nomment jamais le producteur. */
const GENERIC_LINE =
  /appellation|origine|controlee|protegee|mis(e)? en bouteille|produit de|product of|contient|sulfite|grand vin|vin (rouge|blanc|rose)|red wine|white wine|\bvol\b|\bcl\b|\bml\b|propriete|recoltant|negociant|imprime|\blot\b|www|http/;

const PRODUCER_KEYWORDS = /\b(chateau|domaine|clos|maison|mas|terres?|cuvee|cave|caves|famille|vignobles?|tenuta|bodega)\b/;

function compact(value: string): string {
  return normalizeLabelText(value).replace(/ /g, '');
}

/**
 * Distance minimale entre `needle` et une sous-chaîne de `haystack` de
 * longueur voisine : tolère les espaces et lettres mal lus au milieu d'un nom
 * calligraphié (« Saint-F oseph », « Saint- Josep » → saintjoseph).
 */
function bestSubstringDistance(needle: string, haystack: string): number {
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

const APPELLATIONS_BY_LENGTH = Object.keys(APPELLATIONS).sort((a, b) => b.length - a.length);

/** Appellation dans une ligne courte, exacte ou approchée (noms de 8 lettres et plus). */
function appellationInLine(line: string): { name: string; ratio: number } | null {
  const exact = recognizeAppellation(line);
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
 * « Appellation X Contrôlée/Protégée », puis titre court, puis — en dernier
 * recours — une appellation citée dans une phrase.
 */
export function detectAppellation(lines: string[]): string | null {
  for (const line of lines) {
    const match = normalizeLabelText(line).match(/appellation ([a-z ]+?) (controlee|protegee)/);
    if (match && !/^d origine$/.test(match[1])) {
      const found = recognizeAppellation(match[1]);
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
    const found = recognizeAppellation(line);
    if (found) return found;
  }
  return null;
}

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

/**
 * Nom du producteur ou de la cuvée : la première ligne qui ressemble à un
 * titre (2 à 6 mots lisibles, majoritairement des lettres), hors mentions
 * légales et hors appellation. Les mots-clés « Château », « Domaine »… priment.
 */
export function pickDomainLine(lines: string[], appellation: string | null): string | null {
  const appellationKey = appellation ? compact(appellation) : null;
  let best: { line: string; score: number } | null = null;
  lines.forEach((raw, index) => {
    const line = raw.replace(/[|“”"«»_~—–]+/g, ' ').replace(/\s+/g, ' ').trim();
    const normalized = normalizeLabelText(line);
    const words = normalized.split(' ').filter(Boolean);
    if (words.length < 2 || words.length > 6 || normalized.length < 6 || normalized.length > 45) return;
    if (words.some((word) => word.length === 1 && !['d', 'l', 'a'].includes(word))) return;
    const letters = line.replace(/[^\p{L}]/gu, '').length;
    if (letters / line.replace(/\s/g, '').length < 0.85) return;
    if (GENERIC_LINE.test(normalized) || isSentenceLine(line)) return;
    if (appellationKey && bestSubstringDistance(appellationKey, compact(line)) / appellationKey.length <= 0.25) return;
    const score = (PRODUCER_KEYWORDS.test(normalized) ? 2 : 0) + (line === line.toUpperCase() ? 1 : 0) - index * 0.01;
    if (!best || score > best.score) best = { line, score };
  });
  if (!best) return null;
  return toTitleCase((best as { line: string }).line);
}

/** « TERRE DE SCHISTES » → « Terre de Schistes ». */
export function toTitleCase(value: string): string {
  const minor = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'et', 'en', 'sur', 'aux']);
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
