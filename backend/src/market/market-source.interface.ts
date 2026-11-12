/**
 * Formats de bouteille gérés, avec leur équivalent 75 cl pour normalisation.
 * Mêmes facteurs que `FORMAT_VOLUMES_ML` (shared/eligibility) et que le
 * déclencheur SQL `record_platform_sale`.
 */
export const BOTTLE_FORMATS = {
  'demi-bouteille': 0.5,
  bouteille: 1,
  magnum: 2,
  'double-magnum': 4,
  jeroboam: 6,
  rehoboam: 6,
  mathusalem: 8,
  imperiale: 8,
} as const;
export type BottleFormat = keyof typeof BOTTLE_FORMATS;

/** Une vente comparable réelle, telle qu'ingérée depuis une source de marché. */
export interface ComparableSale {
  /** Nom de la source (Wine-Searcher, iDealwine, Liv-ex, Sotheby's, ...). */
  source: string;
  /** Clé du vin (domaine normalisé, sans accents). */
  wine: string;
  millesime: string; // 'NV' accepté
  priceEur: number;
  /** Date de la vente / de l'observation (ISO, jour). */
  saleDate: string;
  format: BottleFormat;
  /** Provenance documentée du lot le cas échéant. */
  provenance?: string;
  /** Référence externe (lot, URL) pour l'auditabilité. */
  reference?: string;
}

export interface ComparableQuery {
  /** Nom/domaine de la bouteille (tolérant à la casse et aux accents). */
  nom: string;
  millesime: string;
}

/**
 * Connecteur d'une source de marché (#69). Implémentations possibles :
 * snapshot local ingéré, API Wine-Searcher/iDealwine, indices Liv-ex,
 * résultats d'enchères. Chaque connecteur reste responsable de son cache.
 */
export interface MarketSource {
  readonly name: string;
  findComparables(query: ComparableQuery): Promise<ComparableSale[]>;
  /**
   * Millésime du référentiel auquel la source rapproche la bouteille, celui
   * dont `findComparables` lit les ventes (même appariement, même cache).
   * Absent pour les sources sans référentiel (jeu local de tests).
   */
  matchWine?(query: ComparableQuery): Promise<EngineWineMatch | null>;
}

/**
 * Vin et millésime du référentiel retenus par le moteur pour une bouteille de
 * cave : la fiche bouteille affiche le marché de CE millésime, jamais une
 * seconde recherche par nom (#220).
 */
export interface EngineWineMatch {
  wineId: string;
  wineVintageId: string;
  /** Nom canonique du vin au référentiel. */
  wineName: string;
  vintage: string;
  /** `exact` / `alias` : sûrs ; `trigram` : similarité approchée, à confirmer. */
  method: 'exact' | 'alias' | 'trigram';
  /** 1 pour un nom ou un alias identique, sinon la similarité trigramme. */
  confidence: number;
}

/** Premier rapprochement proposé par les sources actives, dans leur ordre (null si aucun). */
export async function matchEngineWine(sources: readonly MarketSource[], query: ComparableQuery): Promise<EngineWineMatch | null> {
  for (const source of sources) {
    const match = source.matchWine ? await source.matchWine(query) : null;
    if (match) return match;
  }
  return null;
}

/** Jeton d'injection de la liste des sources actives. */
export const MARKET_SOURCES = 'MARKET_SOURCES';
