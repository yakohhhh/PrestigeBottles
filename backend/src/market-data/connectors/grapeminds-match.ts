import { normalizeWineName, unexplainedWords, WINE_VARIANT_WORDS } from '../../market/wine-name';
import type { GrapemindsSearchItem } from './grapeminds';

/**
 * Rapprochement d'une bouteille de cave avec un résultat de recherche grapeminds.
 *
 * Piège observé sur données réelles : « Chateau Margaux » renvoie d'abord
 * « Pavillon Rouge du Château Margaux », puis « Pavillon Blanc », et même
 * « Château Rauzan-Gassies » rangé sous le producteur « Chateau Margaux ».
 * Le premier résultat n'est donc jamais pris tel quel.
 *
 * `display_name` vaut « Producteur, Cuvée » : la partie après la première
 * virgule (la cuvée) identifie le vin, c'est sur elle que porte la précision.
 *
 * Score (non borné, comparé entre candidats) :
 *   0,5 × rappel     part (pondérée) des mots du NOM demandé présents dans le candidat
 * + 0,5 × précision  part (pondérée) des mots de la CUVÉE du candidat présents dans la
 *                    demande (nom + producteur + appellation)
 * + 0,10 si tous les mots du producteur du candidat figurent dans la demande
 * − 0,10 par mot fort de la cuvée absent de la demande (« rauzan », « labegorce »…)
 * − 0,15 de plus si ce mot est distinctif (« pavillon », « second », « blanc »…)
 * − 0,15 par mot distinctif de la demande absent du candidat
 *
 * Poids des mots : 0 pour les mots vides (de, du, la…), 0,3 pour les mots
 * génériques (château, domaine, mentions de classement…), 1 sinon. Les
 * précisions entre parenthèses de la cuvée sont ignorées.
 *
 * Vocabulaire français, espagnol, italien et portugais : « Bodegas », « Viña »,
 * « Finca » sont des mots génériques de propriété ; « Reserva », « Gran »,
 * « Especial », « Flor », « Crianza » désignent une AUTRE cuvée.
 *
 * `probable` seulement si le meilleur score atteint {@link PROBABLE_THRESHOLD}
 * ET dépasse le suivant d'au moins {@link PROBABLE_MARGIN} (sinon deux vins
 * différents sont aussi plausibles l'un que l'autre) ET qu'aucun mot de
 * variante (`WINE_VARIANT_WORDS` : rosé, reserva, especial, flor, P2…) ni
 * aucun numéro de cuvée (904 / 890) ne sépare la demande du candidat :
 * « Vega Sicilia Único Reserva Especial » n'est jamais « Único » probable,
 * « Flor de Pingus » jamais « Pingus », « Cristal Rosé » jamais « Cristal ». Sous
 * {@link MATCH_FLOOR}, aucun vin n'est retenu (le membre choisit parmi les candidats).
 */
export const PROBABLE_THRESHOLD = 0.8;
export const PROBABLE_MARGIN = 0.05;
export const MATCH_FLOOR = 0.5;

const STOP_WORDS = new Set([
  'de', 'du', 'des', 'la', 'le', 'les', 'l', 'd', 'et', 'en', 'au', 'aux', 'a', 'the', 'of',
  // Espagnol, italien, portugais
  'del', 'el', 'los', 'las', 'y', 'di', 'della', 'do', 'da',
]);
const GENERIC_WORDS = new Set([
  'chateau',
  'domaine',
  'maison',
  'vignobles',
  'vignoble',
  'famille',
  'cave',
  'caves',
  'cellier',
  'winery',
  'estate',
  'wines',
  'vins',
  'vin',
  // Mentions de classement (« Château Margaux (Premier Grand Cru Classé) »).
  'premier',
  '1er',
  'grand',
  'grands',
  'cru',
  'crus',
  'classe',
  'classes',
  'superieur',
  // Espagne : propriété et mentions descriptives (« Bodegas Vega Sicilia », « Viña Tondonia »)
  'bodega',
  'bodegas',
  'dominio',
  'vina',
  'vinas',
  'vinedo',
  'vinedos',
  'finca',
  'pago',
  'celler',
  'cellers',
  'castillo',
  'herederos',
  'tinto',
  'vino',
  // Italie, Portugal
  'tenuta',
  'cantina',
  'azienda',
  'agricola',
  'quinta',
]);
/** Mots qui désignent un AUTRE vin de la même propriété (second vin, blanc, rosé…). */
const DISTINCTIVE_WORDS = new Set([
  'pavillon',
  'second',
  'seconde',
  'blanc',
  'blancs',
  'rouge',
  'rose',
  'petit',
  'petite',
  'carruades',
  'reserve',
  'dame',
  'chapelle',
  'fleur',
  'clos',
  'vintage',
  'millesime',
  'brut',
  'nature',
  'extra',
  'demi',
  'sec',
  // Espagne : mentions d'élevage et cuvées (« Único » ≠ « Único Reserva Especial », « Pingus » ≠ « Flor de Pingus »)
  'reserva',
  'gran',
  'especial',
  'crianza',
  'cosecha',
  'flor',
  'blanco',
  'rosado',
  'joven',
  'roble',
  // Éditions de champagne
  'p2',
  'p3',
  'plenitude',
  'oenotheque',
]);

export type GrapemindsConfidence = 'probable' | 'incertain';

export interface GrapemindsMatchQuery {
  name: string;
  producer?: string | null;
  appellation?: string | null;
}

export interface ScoredCandidate {
  item: GrapemindsSearchItem;
  score: number;
}

export interface GrapemindsMatch {
  best: GrapemindsSearchItem | null;
  /** Score du meilleur candidat (0 sans candidat), arrondi au centième. */
  score: number;
  confidence: GrapemindsConfidence;
  /** 5 meilleurs candidats, du plus au moins probable. */
  candidates: ScoredCandidate[];
}

/** Mots normalisés (sans accents, tirets et apostrophes → espaces). */
export function matchTokens(value: string | null | undefined): string[] {
  if (!value) return [];
  return normalizeWineName(value.replace(/[-'’,.;/&()]/g, ' '))
    .split(' ')
    .filter(Boolean);
}

function weight(token: string): number {
  if (STOP_WORDS.has(token)) return 0;
  if (GENERIC_WORDS.has(token)) return 0.3;
  return 1;
}

function weightOf(tokens: Iterable<string>): number {
  let total = 0;
  for (const token of tokens) total += weight(token);
  return total;
}

/**
 * Partie « cuvée » d'un `display_name` « Producteur, Cuvée » (tout le libellé
 * sans virgule), sans les précisions entre parenthèses (classement…).
 */
function cuveeOf(displayName: string): string {
  const comma = displayName.indexOf(',');
  const cuvee = comma >= 0 ? displayName.slice(comma + 1) : displayName;
  return cuvee.replace(/\([^)]*\)/g, ' ');
}

export function scoreGrapemindsCandidate(query: GrapemindsMatchQuery, item: GrapemindsSearchItem): number {
  const nameTokens = new Set(matchTokens(query.name));
  const queryTokens = new Set([...nameTokens, ...matchTokens(query.producer), ...matchTokens(query.appellation)]);
  const allTokens = new Set([...matchTokens(item.display_name), ...matchTokens(item.producer_display_name)]);
  const cuveeTokens = new Set(matchTokens(cuveeOf(item.display_name)));
  const producerTokens = matchTokens(item.producer_display_name).filter((token) => weight(token) > 0);

  const nameWeight = weightOf(nameTokens);
  const recall = nameWeight > 0 ? weightOf([...nameTokens].filter((token) => allTokens.has(token))) / nameWeight : 0;
  const cuveeWeight = weightOf(cuveeTokens);
  const precision = cuveeWeight > 0 ? weightOf([...cuveeTokens].filter((token) => queryTokens.has(token))) / cuveeWeight : 0;

  let score = 0.5 * recall + 0.5 * precision;
  if (producerTokens.length > 0 && producerTokens.every((token) => queryTokens.has(token))) score += 0.1;
  for (const token of cuveeTokens) {
    if (queryTokens.has(token) || weight(token) < 1) continue;
    score -= 0.1;
    if (DISTINCTIVE_WORDS.has(token)) score -= 0.15;
  }
  for (const token of nameTokens) {
    if (DISTINCTIVE_WORDS.has(token) && !allTokens.has(token)) score -= 0.15;
  }
  return score;
}

/**
 * Vrai si la demande et le candidat ne s'expliquent pas mutuellement : mot de
 * variante présent d'un seul côté (rosé, reserva, flor…), ou mot du nom
 * demandé absent du candidat (« Mission » face à « Château Haut-Brion »,
 * « 904 » face à « 890 »), ou mot de la cuvée absent de la demande
 * (« Grands-Échezeaux » face à « Échezeaux »). Mentions génériques, années et
 * fautes de frappe exceptées. Le candidat reste proposé, jamais « probable ».
 */
export function differsFromCandidate(query: GrapemindsMatchQuery, item: GrapemindsSearchItem): boolean {
  const nameTokens = matchTokens(query.name);
  const queryTokens = new Set([...nameTokens, ...matchTokens(query.producer), ...matchTokens(query.appellation)]);
  const allTokens = new Set([...matchTokens(item.display_name), ...matchTokens(item.producer_display_name)]);
  const cuvee = cuveeOf(item.display_name);
  if (nameTokens.some((token) => !allTokens.has(token) && WINE_VARIANT_WORDS.has(token))) return true;
  if (matchTokens(cuvee).some((token) => !queryTokens.has(token) && WINE_VARIANT_WORDS.has(token))) return true;
  const candidateLabels = [item.display_name, item.producer_display_name ?? '', query.appellation ?? ''];
  if (unexplainedWords(query.name, candidateLabels).length > 0) return true;
  return unexplainedWords(cuvee, [query.name, query.producer ?? '', query.appellation ?? '']).length > 0;
}

/** Meilleur candidat de recherche pour une bouteille, avec un niveau de confiance explicite. */
export function pickGrapemindsMatch(query: GrapemindsMatchQuery, candidates: readonly GrapemindsSearchItem[]): GrapemindsMatch {
  const scored = candidates
    .map((item, index) => ({ item, index, score: scoreGrapemindsCandidate(query, item) }))
    // À score égal, l'ordre de pertinence de grapeminds départage.
    .sort((a, b) => b.score - a.score || a.index - b.index);
  const top = scored.slice(0, 5).map(({ item, score }) => ({ item, score: Math.round(score * 100) / 100 }));
  const first = scored[0];
  if (!first || first.score < MATCH_FLOOR) {
    return { best: null, score: first ? Math.round(first.score * 100) / 100 : 0, confidence: 'incertain', candidates: top };
  }
  const sameWine = (other: GrapemindsSearchItem) => normalizeWineName(other.display_name) === normalizeWineName(first.item.display_name);
  const runnerUp = scored.slice(1).find((other) => !sameWine(other.item));
  const clear = !runnerUp || first.score - runnerUp.score >= PROBABLE_MARGIN;
  return {
    best: first.item,
    score: Math.round(first.score * 100) / 100,
    confidence: first.score >= PROBABLE_THRESHOLD && clear && !differsFromCandidate(query, first.item) ? 'probable' : 'incertain',
    candidates: top,
  };
}
