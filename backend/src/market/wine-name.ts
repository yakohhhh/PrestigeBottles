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
