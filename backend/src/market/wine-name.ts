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

/**
 * Vin du marché correspondant à une bouteille de cave (nom libre, millésime) :
 * même millésime et nom identique (casse, accents et ponctuation ignorés),
 * sinon un libellé partiel qui ne désigne qu'un seul vin. « Cristal »
 * (Cristal ou Cristal Rosé ?) ne rapproche rien plutôt que d'afficher les
 * ventes d'un autre vin. Utilisé par la recherche de ventes d'une bouteille
 * (`market-data/bottle-lookup.service.ts`) et par sa fiche sur le site.
 */
export function pickMarketWine<T extends { wineName: string; vintage: string }>(
  items: readonly T[],
  name: string,
  vintage: string,
): T | null {
  const wanted = normalizeWineName(name);
  if (!wanted) return null;
  const candidates = items.filter((item) => item.vintage === vintage);
  const exact = candidates.find((item) => normalizeWineName(item.wineName) === wanted);
  if (exact) return exact;
  const partial = candidates.filter((item) => {
    const candidate = normalizeWineName(item.wineName);
    return candidate.includes(wanted) || wanted.includes(candidate);
  });
  return partial.length === 1 ? partial[0] : null;
}
