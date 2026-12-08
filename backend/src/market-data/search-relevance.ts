import { normalizeWineName } from './normalize';

/** Résultat de recherche à classer (`search_wines`, enrichi des alias du vin). */
export interface RelevanceHit {
  wineId: string;
  wineName: string;
  similarity: number;
  aliases?: readonly string[];
}

/**
 * Rang d'un vin pour une recherche normalisée (#260) :
 * 0 nom ou alias identique ; 1 nom qui commence par la recherche ;
 * 2 nom qui contient la recherche (mots entiers) ; 3 simple ressemblance.
 */
export function relevanceTier(query: string, hit: RelevanceHit): number {
  const name = normalizeWineName(hit.wineName);
  if (name === query || (hit.aliases ?? []).some((alias) => normalizeWineName(alias) === query)) return 0;
  if (name.startsWith(`${query} `)) return 1;
  if (` ${name} `.includes(` ${query} `)) return 2;
  return 3;
}

/**
 * Identifiants des vins du plus au moins pertinent : rang, puis similarité
 * trigramme, puis nom le plus court (« Château Margaux » avant « Pavillon
 * Rouge du Château Margaux »), puis ordre alphabétique.
 */
export function rankSearchHits(search: string, hits: readonly RelevanceHit[]): string[] {
  const query = normalizeWineName(search);
  return hits
    .map((hit) => ({ hit, tier: relevanceTier(query, hit), name: normalizeWineName(hit.wineName) }))
    .sort(
      (a, b) =>
        a.tier - b.tier ||
        b.hit.similarity - a.hit.similarity ||
        a.name.length - b.name.length ||
        a.name.localeCompare(b.name),
    )
    .map(({ hit }) => hit.wineId);
}

/**
 * Trie des lignes (vin × millésime) selon le classement des vins ; tri stable :
 * les millésimes d'un même vin gardent leur ordre d'origine (cote décroissante).
 */
export function orderByRelevance<T>(rows: readonly T[], rankedWineIds: readonly string[], wineIdOf: (row: T) => string): T[] {
  const position = new Map(rankedWineIds.map((id, index) => [id, index]));
  const last = rankedWineIds.length;
  return rows
    .map((row, index) => ({ row, index, rank: position.get(wineIdOf(row)) ?? last }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map(({ row }) => row);
}
