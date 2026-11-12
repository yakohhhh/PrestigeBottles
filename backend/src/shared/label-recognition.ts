import { Region } from './types';
import { APPELLATIONS, KNOWN_DOMAINS } from './wine-database';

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

export interface RecognizedWine {
  domain: string;
  appellation: string;
  region: Region;
  /** 'exacte' = sous-chaîne, 'approchee' = tolérance aux erreurs OCR. */
  match: 'exacte' | 'approchee';
  /** 0 (identique) à 1 (très différent) pour les correspondances approchées. */
  distanceRatio: number;
}

/** Tolérance d'erreurs OCR : ~1 caractère sur 5, bornée. */
const FUZZY_MAX_RATIO = 0.22;

function bestWindowDistance(needle: string, haystackWords: string[]): number {
  const needleWords = needle.split(' ');
  const windowSize = needleWords.length;
  if (haystackWords.length < windowSize) {
    return levenshtein(needle, haystackWords.join(' '));
  }

  let best = Number.POSITIVE_INFINITY;
  for (let i = 0; i + windowSize <= haystackWords.length; i++) {
    const window = haystackWords.slice(i, i + windowSize).join(' ');
    const distance = levenshtein(needle, window);
    if (distance < best) best = distance;
    if (best === 0) break;
  }
  return best;
}

/**
 * Reconnaissance d'un vin connu dans un texte d'étiquette OCR.
 *
 * 1. Correspondance exacte insensible aux accents/casse (« CHÂTEAU MARGAUX »
 *    reconnaît « Chateau Margaux »).
 * 2. Correspondance approchée par fenêtre glissante + Levenshtein pour tolérer
 *    les erreurs de lecture (« CHATEAV MARGAVX » → Chateau Margaux).
 */
export function recognizeKnownWine(rawText: string): RecognizedWine | null {
  const text = normalizeLabelText(rawText);
  if (!text) return null;
  const textWords = text.split(' ');

  let best: RecognizedWine | null = null;

  for (const [domainName, data] of Object.entries(KNOWN_DOMAINS)) {
    const normalized = normalizeLabelText(domainName);

    if (text.includes(normalized)) {
      return {
        domain: domainName,
        appellation: data.appellation,
        region: data.region,
        match: 'exacte',
        distanceRatio: 0,
      };
    }

    const distance = bestWindowDistance(normalized, textWords);
    const ratio = distance / normalized.length;
    if (ratio <= FUZZY_MAX_RATIO && (best === null || ratio < best.distanceRatio)) {
      best = {
        domain: domainName,
        appellation: data.appellation,
        region: data.region,
        match: 'approchee',
        distanceRatio: Number(ratio.toFixed(3)),
      };
    }
  }

  return best;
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
