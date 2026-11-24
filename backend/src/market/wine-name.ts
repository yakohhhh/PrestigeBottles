/**
 * Normalisation tolérante d'un nom de vin : minuscules, sans accents ni
 * ponctuation, espaces simples. Même règle que la fonction SQL
 * `public.normalize_wine_name` (index trigrammes) : modifier les deux ensemble.
 */
export function normalizeWineName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Mots vides ignorés pour comparer deux libellés (français, espagnol, italien, anglais). */
export const WINE_NAME_STOP_WORDS: ReadonlySet<string> = new Set([
  'de', 'du', 'des', 'la', 'le', 'les', 'l', 'd', 'et', 'en', 'au', 'aux', 'a',
  'del', 'el', 'los', 'las', 'y', 'di', 'della', 'the', 'of',
]);

/**
 * Mots qui désignent un AUTRE vin de la même propriété : couleur, second vin,
 * cuvée de sélection, mention d'élevage espagnole, édition de champagne.
 * « Flor de Pingus » n'est pas « Pingus », « Único Reserva Especial » n'est
 * pas « Único », « Cristal Rosé » n'est pas « Cristal », « P2 » n'est pas
 * « Dom Pérignon » : un libellé qui en porte un de plus (ou de moins) qu'un
 * autre ne désigne jamais le même vin. Forme normalisée (sans accents).
 * Partagé par la fiche bouteille (`pickMarketWine`), le moteur de
 * valorisation (`chooseEngineWine`) et grapeminds (`grapeminds-match.ts`).
 */
export const WINE_VARIANT_WORDS: ReadonlySet<string> = new Set([
  // Couleur
  'rose', 'rosado', 'blanc', 'blancs', 'blanco', 'rouge',
  // Second vin, autre cuvée de la propriété
  'pavillon', 'second', 'seconde', 'petit', 'petite', 'carruades', 'dame', 'chapelle', 'fleur', 'flor', 'reserve',
  // Mentions espagnoles d'élevage ou de sélection
  'reserva', 'gran', 'especial', 'crianza',
  // Éditions de champagne
  'p2', 'p3', 'plenitude', 'oenotheque',
]);

/** Mots significatifs d'un libellé (normalisé, sans mots vides). */
export function wineNameTokens(value: string): string[] {
  return normalizeWineName(value.replace(/[-'’,.;/&()]/g, ' '))
    .split(' ')
    .filter((token) => token && !WINE_NAME_STOP_WORDS.has(token));
}

function isSubset(small: ReadonlySet<string>, large: ReadonlySet<string>): boolean {
  for (const token of small) if (!large.has(token)) return false;
  return true;
}

/** Vrai si l'un des deux libellés porte un mot de variante que l'autre n'a pas. */
export function differsByVariant(left: string, right: string): boolean {
  const a = new Set(wineNameTokens(left));
  const b = new Set(wineNameTokens(right));
  for (const token of a) if (!b.has(token) && WINE_VARIANT_WORDS.has(token)) return true;
  for (const token of b) if (!a.has(token) && WINE_VARIANT_WORDS.has(token)) return true;
  return false;
}

/**
 * Mots descriptifs qui ne désignent pas un vin particulier (type, mention
 * générique, format) : tolérés en plus du nom dans un libellé saisi.
 */
export const WINE_DESCRIPTOR_WORDS: ReadonlySet<string> = new Set([
  'chateau', 'domaine', 'maison', 'champagne', 'brut', 'millesime', 'millesimee', 'vintage', 'cuvee',
  'grand', 'vin', 'vino', 'vins', 'wine', 'cru', 'crus', 'classe', 'premier', 'aoc', 'aop', 'doc', 'docg',
  'igt', 'magnum', 'bouteille', 'cl', 'red', 'tinto', 'bodega', 'bodegas', 'estate',
]);

/** Distance d'édition (Levenshtein) bornée aux mots courts d'un libellé. */
function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i];
    for (let j = 1; j <= b.length; j += 1) {
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    previous = current;
  }
  return previous[b.length];
}

/** Même mot à une faute de frappe près (« margau » / « margaux »), jamais pour les nombres. */
function sameWord(typed: string, known: string): boolean {
  if (typed === known) return true;
  if (/\d/.test(typed) || /\d/.test(known) || Math.min(typed.length, known.length) < 4) return false;
  return editDistance(typed, known) <= (Math.max(typed.length, known.length) > 6 ? 2 : 1);
}

/**
 * Mots significatifs du libellé saisi que rien n'explique dans les libellés
 * d'un vin (ni le même mot à une faute près, ni un mot descriptif, ni une
 * année) : « Mission » dans « Château La Mission Haut-Brion » face à
 * « Château Haut-Brion ». Un seul suffit à refuser un rapprochement approché.
 */
export function unexplainedWords(typed: string, labels: readonly string[]): string[] {
  const known = labels.flatMap(wineNameTokens);
  return wineNameTokens(typed).filter(
    (token) =>
      !WINE_DESCRIPTOR_WORDS.has(token) &&
      !/^(18|19|20)\d{2}$/.test(token) &&
      !known.some((candidate) => sameWord(token, candidate)),
  );
}

/** Vin connu du référentiel (nom canonique, libellés usuels, producteur). */
export interface KnownWine {
  /** Identifiant stable ; à défaut, le nom normalisé identifie le vin. */
  id?: string;
  name: string;
  aliases?: readonly string[];
  producer?: string | null;
}

function knownKey(wine: KnownWine): string {
  return wine.id ?? normalizeWineName(wine.name);
}

/** Libellés usuels d'un vin : alias et « producteur + nom » (si le nom ne contient pas déjà le producteur). */
function labelsOf(wine: KnownWine): string[] {
  const name = normalizeWineName(wine.name);
  const labels = (wine.aliases ?? []).map(normalizeWineName);
  const producer = wine.producer ? normalizeWineName(wine.producer) : '';
  if (producer && !` ${name} `.includes(` ${producer} `)) labels.push(`${producer} ${name}`);
  return labels.filter(Boolean);
}

/** Nom canonique et libellés usuels d'un vin. */
export function knownWineLabels(wine: KnownWine): string[] {
  return [wine.name, ...labelsOf(wine)];
}

function tokenSetsOf(wine: KnownWine): Set<string>[] {
  return knownWineLabels(wine).map((label) => new Set(wineNameTokens(label)));
}

/** Vrai si tous les mots significatifs du libellé saisi figurent dans l'un des libellés du vin. */
export function coversTypedName(typed: string, wine: KnownWine): boolean {
  const tokens = new Set(wineNameTokens(typed));
  return tokens.size > 0 && tokenSetsOf(wine).some((set) => isSubset(tokens, set));
}

/** Mots significatifs d'un libellé, sans mentions génériques (domaine, château…), triés : ordre indifférent. */
function significantWordKey(value: string): string {
  return [...new Set(wineNameTokens(value).filter((token) => !WINE_DESCRIPTOR_WORDS.has(token)))].sort().join(' ');
}

/**
 * Vin connu que désigne EXACTEMENT un libellé saisi :
 * - `exact` : son nom canonique (casse, accents et ponctuation ignorés) ;
 * - `alias` : les mots du nom canonique dans un autre ordre (mentions
 *   génériques ignorées, au moins deux mots, un seul vin), ou un libellé usuel
 *   ou « producteur + nom », à condition qu'aucun
 *   autre vin connu ne contienne aussi tous les mots de ce libellé
 *   (« Cristal » est un alias de Cristal, mais Cristal Rosé le contient
 *   aussi : ambigu, donc aucun vin).
 * Renvoie null si rien n'est désigné sans ambiguïté.
 */
export function identifyKnownWine<T extends KnownWine>(name: string, known: readonly T[]): { wine: T; method: 'exact' | 'alias' } | null {
  const wanted = normalizeWineName(name);
  if (!wanted) return null;
  const distinct = (wines: T[]) => [...new Map(wines.map((wine) => [knownKey(wine), wine])).values()];

  const byName = distinct(known.filter((wine) => normalizeWineName(wine.name) === wanted));
  if (byName.length === 1) return { wine: byName[0], method: 'exact' };
  if (byName.length > 1) return null;

  // Mêmes mots que le nom canonique dans un autre ordre, mentions génériques
  // ignorées (#254) : « Chambertin Armand Rousseau » est « Domaine Armand
  // Rousseau Chambertin ». Au moins deux mots, et un seul vin désigné.
  const typedWords = significantWordKey(wanted);
  if (typedWords.includes(' ')) {
    const byWords = distinct(known.filter((wine) => significantWordKey(wine.name) === typedWords));
    if (byWords.length === 1) return { wine: byWords[0], method: 'alias' };
  }

  const byAlias = distinct(known.filter((wine) => labelsOf(wine).includes(wanted)));
  if (byAlias.length !== 1) return null;
  const [wine] = byAlias;
  const tokens = new Set(wineNameTokens(wanted));
  const ambiguous = known.some(
    (other) => knownKey(other) !== knownKey(wine) && tokenSetsOf(other).some((set) => isSubset(tokens, set)),
  );
  return ambiguous ? null : { wine, method: 'alias' };
}

/**
 * Vin du marché correspondant à une bouteille de cave (nom libre, millésime),
 * parmi des fiches du marché (`items`, tous millésimes) et, si fourni, le
 * référentiel (`known`, alias compris). Jamais le vin voisin :
 *
 * 1. nom identique au même millésime ;
 * 2. nom qui identifie un vin connu (nom canonique ou alias sans ambiguïté) :
 *    ce vin à ce millésime, sinon rien (« Flor de Pingus 2019 » absent du
 *    marché ne devient pas « Pingus 2019 ») ;
 * 3. libellé partiel, par mots entiers, dans un sens ou dans l'autre, retenu
 *    seulement s'il ne désigne qu'un vin et si :
 *    - aucun mot de variante ne sépare les deux libellés (rosé, reserva, flor…) ;
 *    - libellé saisi moins précis (« Cristal ») : aucun autre vin connu ne
 *      contient aussi tous ses mots (Cristal Rosé) ;
 *    - libellé saisi plus précis (« … Cristal Brut Millésimé ») : les mots en
 *      plus ne sont que des mentions génériques ou l'année, et il ne contient
 *      pas le nom plus long d'un autre vin connu.
 *
 * Les candidats sont TOUS les résultats du millésime : l'appelant ne doit pas
 * tronquer la liste (une sélection sur une page partielle choisirait au hasard).
 * Utilisé par la recherche de ventes d'une bouteille (`market-data/bottle-lookup.service.ts`).
 */
export function pickMarketWine<T extends { wineName: string; vintage: string }>(
  items: readonly T[],
  name: string,
  vintage: string,
  options: { known?: readonly KnownWine[] } = {},
): T | null {
  const wanted = normalizeWineName(name);
  if (!wanted) return null;
  const candidates = items.filter((item) => item.vintage === vintage);
  const exact = candidates.find((item) => normalizeWineName(item.wineName) === wanted);
  if (exact) return exact;

  const known: KnownWine[] = [...(options.known ?? []), ...items.map((item) => ({ name: item.wineName }))];
  const identified = identifyKnownWine(name, known);
  if (identified) {
    const target = normalizeWineName(identified.wine.name);
    return candidates.find((item) => normalizeWineName(item.wineName) === target) ?? null;
  }

  const typed = new Set(wineNameTokens(name));
  if (typed.size === 0) return null;
  const knownSets = known.map((wine) => ({ name: normalizeWineName(wine.name), sets: tokenSetsOf(wine) }));
  const partial = candidates.filter((item) => {
    const candidateName = normalizeWineName(item.wineName);
    const candidate = new Set(wineNameTokens(item.wineName));
    const lessPrecise = isSubset(typed, candidate);
    const morePrecise = isSubset(candidate, typed);
    if (!lessPrecise && !morePrecise) return false;
    if (differsByVariant(name, item.wineName)) return false;
    const others = knownSets.filter((other) => other.name !== candidateName);
    if (lessPrecise && others.some((other) => other.sets.some((set) => isSubset(typed, set)))) return false;
    if (morePrecise && !lessPrecise) {
      // Mots saisis en plus : seulement des mentions génériques ou l'année, jamais un autre nom (« Mission »).
      if (unexplainedWords(name, [item.wineName]).length > 0) return false;
      if (others.some((other) => other.sets.some((set) => set.size > candidate.size && isSubset(set, typed)))) return false;
    }
    return true;
  });
  const names = new Set(partial.map((item) => normalizeWineName(item.wineName)));
  return names.size === 1 ? partial[0] : null;
}
