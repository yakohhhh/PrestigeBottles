/**
 * Niveaux de liquidité (#258), identiques partout : fiche bouteille, page
 * Liquidité, tableau de bord, analyses, alertes. Fichier sans import, lu par
 * le backend et par le site (`@/backend/src/shared/liquidity-levels`).
 * Le score lui-même est calculé par `backend/src/market/liquidity.ts`.
 */

export type LiquidityLevel = 'haute' | 'moyenne' | 'basse';

/** Score à partir duquel la liquidité est haute. */
export const LIQUIDITY_HIGH = 75;
/** Score à partir duquel la liquidité est moyenne (en dessous : basse). */
export const LIQUIDITY_MEDIUM = 50;

/** Niveau d'un score ; null si le score est inconnu (moins de 3 ventes distinctes sur 36 mois). */
export function liquidityLevel(score: number | null | undefined): LiquidityLevel | null {
  if (typeof score !== 'number' || !Number.isFinite(score)) return null;
  if (score >= LIQUIDITY_HIGH) return 'haute';
  if (score >= LIQUIDITY_MEDIUM) return 'moyenne';
  return 'basse';
}
