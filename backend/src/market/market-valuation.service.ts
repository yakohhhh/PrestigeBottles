import { Inject, Injectable, Optional } from '@nestjs/common';
import { BottleCondition } from '../shared/types';
import { APPELLATIONS, KNOWN_DOMAINS } from '../shared/wine-database';
import { getQualityMultiplier, getVintageMultiplier } from '../shared/valuation';
import { ConditionImpact, conditionImpact } from './condition-factors';
import {
  BOTTLE_FORMATS,
  ComparableSale,
  MARKET_SOURCES,
  MarketSource,
} from './market-source.interface';
import { normalizeWineName } from './wine-name';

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

export interface MarketValuation {
  /** 'ventes-comparables' quand assez de données réelles, sinon repli documenté. */
  basis: 'ventes-comparables' | 'repli-heuristique';
  currency: 'EUR';
  estimatedLow: number;
  estimatedMid: number;
  estimatedHigh: number;
  /** Détail auditable des ventes utilisées (source, prix, date, pondération). */
  comparablesUsed: UsedComparable[];
  /** Sources distinctes ayant contribué. */
  sources: string[];
  /** Date de calcul de l'estimation. */
  asOf: string;
  conditionImpact: ConditionImpact;
  stats: MarketStats;
  /** Présent uniquement en repli : pourquoi et comment la valeur est obtenue. */
  fallbackReason?: string;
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
      return this.fallbackEstimate(query, condition, collected.length);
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
   * Repli documenté quand moins de MIN_COMPARABLES ventes réelles sont
   * disponibles : barème appellation/domaine × multiplicateurs millésime et
   * qualité. Déterministe — aucun bruit aléatoire (#69).
   */
  private fallbackEstimate(
    query: ValuationQuery,
    condition: ConditionImpact,
    comparablesFound: number,
  ): MarketValuation {
    const normalized = normalizeWineName(query.nom);
    const knownDomain = Object.entries(KNOWN_DOMAINS).find(
      ([name]) => normalizeWineName(name) === normalized,
    );

    let basePrice: number;
    let basis: string;
    if (knownDomain) {
      basePrice = knownDomain[1].base;
      basis = `barème domaine connu (${knownDomain[0]})`;
    } else if (query.appellation && APPELLATIONS[query.appellation]) {
      basePrice = APPELLATIONS[query.appellation].base;
      basis = `barème appellation (${query.appellation})`;
    } else {
      basePrice = 25;
      basis = 'barème générique (vin non référencé)';
    }

    const vintage = /^\d{4}$/.test(query.millesime) ? Number(query.millesime) : null;
    const mid = Math.round(
      basePrice *
        getVintageMultiplier(vintage) *
        getQualityMultiplier(query.detectedQuality ?? 'Inconnu') *
        condition.multiplier,
    );

    return {
      basis: 'repli-heuristique',
      currency: 'EUR',
      estimatedLow: Math.round(mid * 0.8),
      estimatedMid: mid,
      estimatedHigh: Math.round(mid * 1.2),
      comparablesUsed: [],
      sources: [],
      asOf: new Date().toISOString(),
      conditionImpact: condition,
      stats: {
        comparablesCount: comparablesFound,
        sourcesCount: 0,
        dispersionRatio: null,
        medianAgeDays: null,
      },
      fallbackReason: `Moins de ${MIN_COMPARABLES} ventes comparables trouvées (${comparablesFound}) : ${basis}, multiplicateurs millésime/qualité, sans composante aléatoire.`,
    };
  }
}
