import { Inject, Injectable, Optional } from '@nestjs/common';
import { BottleCondition } from '../shared/types';
import { ConditionImpact, conditionImpact } from './condition-factors';
import {
  BOTTLE_FORMATS,
  ComparableSale,
  MARKET_SOURCES,
  MarketSource,
} from './market-source.interface';

/** Nombre minimal de comparables pour une estimation adossée au marché. */
export const MIN_COMPARABLES = 3;

/** Demi-vie de la pondération par récence (une vente d'il y a un an pèse moitié moins). */
export const RECENCY_HALF_LIFE_DAYS = 365;

export interface UsedComparable {
  source: string;
  priceEur: number;
  /** Prix ramené à l'équivalent bouteille 75 cl. */
  normalizedPriceEur: number;
  saleDate: string;
  format: string;
  weight: number;
  provenance?: string;
  reference?: string;
}

export interface MarketStats {
  comparablesCount: number;
  sourcesCount: number;
  /** (p75 - p25) / médiane, null si non calculable. */
  dispersionRatio: number | null;
  medianAgeDays: number | null;
}

/**
 * Base d'une valorisation : `ventes-comparables` quand au moins
 * MIN_COMPARABLES ventes conclues réelles existent, sinon
 * `donnees-insuffisantes` (aucun chiffre publié, aucun barème de repli).
 */
export type MarketValuationBasis = 'ventes-comparables' | 'donnees-insuffisantes';

export interface MarketValuation {
  basis: MarketValuationBasis;
  currency: 'EUR';
  /** Fourchette P25 / médiane / P75 pondérées ; null si données insuffisantes. */
  estimatedLow: number | null;
  estimatedMid: number | null;
  estimatedHigh: number | null;
  /** Détail auditable des ventes utilisées (source, prix, date, pondération). */
  comparablesUsed: UsedComparable[];
  /** Sources distinctes ayant contribué. */
  sources: string[];
  /** Date de calcul de l'estimation. */
  asOf: string;
  conditionImpact: ConditionImpact;
  stats: MarketStats;
  /** Présent uniquement si données insuffisantes : pourquoi aucune cote n'est publiée. */
  insufficientReason?: string;
}

/** Vrai quand la valorisation porte une cote de marché chiffrée (ventes comparables). */
export function hasMarketEstimate<T extends { estimatedMid: number | null }>(
  valuation: T,
): valuation is T & { estimatedMid: number } {
  return typeof valuation.estimatedMid === 'number' && Number.isFinite(valuation.estimatedMid);
}

/** Libellé lisible de l'absence de cote (« données insuffisantes »). */
export function insufficientDataReason(comparablesFound: number): string {
  return comparablesFound === 0
    ? `Données insuffisantes : aucune vente comparable conclue trouvée (minimum ${MIN_COMPARABLES}). Aucune cote n'est estimée.`
    : `Données insuffisantes : ${comparablesFound} vente${comparablesFound > 1 ? 's' : ''} comparable${comparablesFound > 1 ? 's' : ''} conclue${comparablesFound > 1 ? 's' : ''} trouvée${comparablesFound > 1 ? 's' : ''}, minimum ${MIN_COMPARABLES}. Aucune cote n'est estimée.`;
}

export interface ValuationQuery {
  nom: string;
  millesime: string;
  appellation?: string;
  detectedQuality?: string;
  condition?: BottleCondition;
}

export function weightedQuantile(
  entries: { value: number; weight: number }[],
  quantile: number,
): number {
  const sorted = [...entries].sort((a, b) => a.value - b.value);
  const totalWeight = sorted.reduce((sum, e) => sum + e.weight, 0);
  if (totalWeight === 0 || sorted.length === 0) return 0;

  let cumulative = 0;
  for (const entry of sorted) {
    cumulative += entry.weight;
    if (cumulative / totalWeight >= quantile) {
      return entry.value;
    }
  }
  return sorted[sorted.length - 1].value;
}

/** Statistiques pondérées d'un ensemble de ventes comparables (sans état de la bouteille). */
export interface ComparableStats {
  used: UsedComparable[];
  median: number;
  p25: number;
  p75: number;
  medianAgeDays: number;
  dispersionRatio: number | null;
}

/**
 * Cœur du moteur (#69), partagé avec la synthèse de marché par millésime
 * (`market-data/summary.ts`) : prix ramenés à l'équivalent 75 cl, pondérés
 * par récence (demi-vie 12 mois) et format, médiane et P25/P75 pondérés.
 * Fonction pure : `now` est fourni par l'appelant.
 */
export function computeComparableStats(sales: ComparableSale[], now: number): ComparableStats {
  const used: UsedComparable[] = sales.map((sale) => {
    const volumeFactor = BOTTLE_FORMATS[sale.format] ?? 1;
    const normalizedPriceEur = sale.priceEur / volumeFactor;
    const ageDays = Math.max(0, (now - new Date(sale.saleDate).getTime()) / 86_400_000);
    const recencyWeight = Math.pow(0.5, ageDays / RECENCY_HALF_LIFE_DAYS);
    // Les formats non standard sont conservés mais pèsent moins (marché du
    // format ≠ marché de la bouteille).
    const formatWeight = sale.format === 'bouteille' ? 1 : 0.7;
    return {
      source: sale.source,
      priceEur: sale.priceEur,
      normalizedPriceEur: Math.round(normalizedPriceEur),
      saleDate: sale.saleDate,
      format: sale.format,
      weight: Number((recencyWeight * formatWeight).toFixed(4)),
      provenance: sale.provenance,
      reference: sale.reference,
    };
  });

  const entries = used.map((u) => ({ value: u.normalizedPriceEur, weight: u.weight }));
  const median = weightedQuantile(entries, 0.5);
  const p25 = weightedQuantile(entries, 0.25);
  const p75 = weightedQuantile(entries, 0.75);

  const ages = sales
    .map((sale) => Math.max(0, (now - new Date(sale.saleDate).getTime()) / 86_400_000))
    .sort((a, b) => a - b);
  const medianAgeDays = ages.length ? Math.round(ages[Math.floor(ages.length / 2)]) : 0;

  const dispersionRatio = median > 0 ? Number(((p75 - p25) / median).toFixed(4)) : null;
  return { used, median, p25, p75, medianAgeDays, dispersionRatio };
}

@Injectable()
export class MarketValuationService {
  constructor(
    @Optional() @Inject(MARKET_SOURCES) private readonly sources: MarketSource[] = [],
  ) {}

  /**
   * Estimation adossée aux ventes comparables réelles (#69) : médiane pondérée
   * par récence et format, fourchette par quantiles pondérés (P25/P75), état
   * appliqué en dernier (#71). Sans aléa : deux appels identiques donnent le
   * même résultat (hors nouvelles ingestions).
   */
  async estimate(query: ValuationQuery): Promise<MarketValuation> {
    const now = Date.now();
    const collected: ComparableSale[] = [];

    for (const source of this.sources) {
      const sales = await source.findComparables({ nom: query.nom, millesime: query.millesime });
      collected.push(...sales);
    }

    const condition = conditionImpact(query.condition);

    if (collected.length < MIN_COMPARABLES) {
      return this.insufficientData(collected, condition, now);
    }

    const { used, median, p25, p75, medianAgeDays, dispersionRatio } = computeComparableStats(collected, now);
    return {
      basis: 'ventes-comparables',
      currency: 'EUR',
      estimatedLow: Math.round(p25 * condition.multiplier),
      estimatedMid: Math.round(median * condition.multiplier),
      estimatedHigh: Math.round(p75 * condition.multiplier),
      comparablesUsed: used,
      sources: [...new Set(used.map((u) => u.source))],
      asOf: new Date(now).toISOString(),
      conditionImpact: condition,
      stats: {
        comparablesCount: used.length,
        sourcesCount: new Set(used.map((u) => u.source)).size,
        dispersionRatio,
        medianAgeDays,
      },
    };
  }

  /**
   * Moins de MIN_COMPARABLES ventes conclues : aucune cote n'est publiée
   * (pas de barème de repli, pas de chiffre inventé). Les rares ventes
   * trouvées restent exposées pour l'auditabilité.
   */
  private insufficientData(
    collected: ComparableSale[],
    condition: ConditionImpact,
    now: number,
  ): MarketValuation {
    const stats = collected.length > 0 ? computeComparableStats(collected, now) : null;
    const used = stats?.used ?? [];
    return {
      basis: 'donnees-insuffisantes',
      currency: 'EUR',
      estimatedLow: null,
      estimatedMid: null,
      estimatedHigh: null,
      comparablesUsed: used,
      sources: [...new Set(used.map((u) => u.source))],
      asOf: new Date(now).toISOString(),
      conditionImpact: condition,
      stats: {
        comparablesCount: used.length,
        sourcesCount: new Set(used.map((u) => u.source)).size,
        dispersionRatio: null,
        medianAgeDays: stats ? stats.medianAgeDays : null,
      },
      insufficientReason: insufficientDataReason(used.length),
    };
  }
}
