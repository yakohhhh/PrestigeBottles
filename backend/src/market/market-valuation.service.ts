import { Inject, Injectable, Optional } from '@nestjs/common';
import { BottleCondition } from '../shared/types';
import { ConditionImpact, conditionImpact } from './condition-factors';
import { lang } from '../common/lang';
import {
  computeCote,
  RECENCY_HALF_LIFE_DAYS,
  weightedQuantile,
  type CoteConfidence,
  type CoteDecision,
  type CoteLot,
} from './cote';
import type { CodedReason } from './reason-codes';
import { computeLiquidity, computeTrend12m, type MarketLiquidity, type MarketTrend } from './liquidity';
import {
  BOTTLE_FORMATS,
  ComparableSale,
  MARKET_SOURCES,
  MarketSource,
} from './market-source.interface';

/** Demi-vie de la pondération et quantiles pondérés : réexportés du calcul unique (`cote.ts`). */
export { RECENCY_HALF_LIFE_DAYS, weightedQuantile };

export interface UsedComparable {
  source: string;
  priceEur: number;
  /** Prix net comparable ramené à l'équivalent bouteille 75 cl. */
  normalizedPriceEur: number;
  saleDate: string;
  format: string;
  /** Poids du lot : récence × format, partagé entre les lots d'une même vente. */
  weight: number;
  provenance?: string;
  reference?: string;
  /** Maison (table libellé → maison), vente distincte et lots de cette vente (#194). */
  house: string;
  saleKey: string;
  lotsInSale: number;
  venue?: string;
  saleName?: string;
  /** Pays du lieu de vente et devise publiée, conservés depuis l'observation. */
  country?: string;
  currency?: string;
}

export interface MarketStats {
  /** Ventes distinctes retenues (#194) : c'est elles que compte la règle des 3 ventes. */
  comparablesCount: number;
  /** Lots vendus retenus (plusieurs lots peuvent venir d'une même vente). */
  lotsCount: number;
  /** Maisons distinctes. */
  housesCount: number;
  sourcesCount: number;
  /** (p75 - p25) / médiane, null si non calculable. */
  dispersionRatio: number | null;
  medianAgeDays: number | null;
}

/**
 * Base d'une valorisation : `ventes-comparables` quand au moins
 * 3 lots de 3 ventes distinctes existent, sinon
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
  /** Détail auditable des lots utilisés (source, maison, vente, prix, date, pondération). */
  comparablesUsed: UsedComparable[];
  /** Sources distinctes ayant contribué. */
  sources: string[];
  /** Date d'estimation (les ventes postérieures sont écartées). */
  asOf: string;
  conditionImpact: ConditionImpact;
  stats: MarketStats;
  /** Confiance de la cote (barème unique de `cote.ts`, avant l'état de la bouteille). */
  marketConfidence: CoteConfidence;
  /** Décision codée (#70) : abstention, indicative (confiance < 70) ou confirmée. */
  decision: CoteDecision;
  /** Étapes du calcul de la cote, en clair. */
  explanation: string[];
  /** Code et paramètres de chaque étape, même ordre que `explanation` (#204). */
  explanationCodes: CodedReason[];
  methodVersion: string;
  /**
   * Liquidité calculée sur les ventes retenues (36 mois, #258) : la seule
   * présentée à l'utilisateur, jamais une valeur saisie.
   */
  liquidity: MarketLiquidity;
  /** Tendance 12 mois issue des ventes ; `pct` null si trop peu de ventes (#258). */
  trend12m: MarketTrend;
  /** Présent uniquement si données insuffisantes : pourquoi aucune cote n'est publiée. */
  insufficientReason?: string;
  insufficientReasonCode?: CodedReason;
}

/** Vrai quand la valorisation porte une cote de marché chiffrée (ventes comparables). */
export function hasMarketEstimate<T extends { estimatedMid: number | null }>(
  valuation: T,
): valuation is T & { estimatedMid: number } {
  return typeof valuation.estimatedMid === 'number' && Number.isFinite(valuation.estimatedMid);
}

export interface ValuationQuery {
  nom: string;
  millesime: string;
  appellation?: string;
  detectedQuality?: string;
  condition?: BottleCondition;
}

/** Vente comparable d'une source → lot du calcul de la cote (maison, vente, pays et devise conservés). */
export function lotFromComparable(sale: ComparableSale, id: string): CoteLot {
  const factor = BOTTLE_FORMATS[sale.format] ?? 1;
  return {
    id,
    sourceId: sale.sourceId ?? sale.source,
    kind: sale.kind ?? null,
    priceEur75cl: sale.priceEur75cl ?? Math.round((sale.priceEur / factor) * 100) / 100,
    observedAt: sale.saleDate,
    format: sale.format,
    venue: sale.venue ?? null,
    saleName: sale.saleName ?? null,
    country: sale.country ?? null,
    currency: sale.currency ?? null,
    reference: sale.reference ?? null,
    provenance: sale.provenance ?? null,
    priceTaxBasis: sale.priceTaxBasis ?? null,
  };
}

/**
 * Valorisation depuis des ventes comparables collectées (#69, #194) :
 * délègue au calcul unique de la cote (`computeCote`), le même que la
 * synthèse de marché et la fiche marché, puis applique l'état (#71).
 * Fonction pure : `asOf` est fourni par l'appelant.
 */
export function valuationFromComparables(collected: ComparableSale[], options: { asOf: Date; condition?: BottleCondition }): MarketValuation {
  const condition = conditionImpact(options.condition);
  const byId = new Map<string, ComparableSale>();
  const lots = collected.map((sale) => {
    // Identifiant stable (référence, sinon source + date + prix), suffixé en cas de doublon.
    const base = sale.reference ?? `${sale.source}@${sale.saleDate}@${sale.priceEur}`;
    let id = base;
    for (let n = 2; byId.has(id); n += 1) id = `${base}#${n}`;
    byId.set(id, sale);
    return lotFromComparable(sale, id);
  });
  const cote = computeCote(lots, { asOf: options.asOf, lang: lang() });
  const used: UsedComparable[] = cote.comparables.map((c) => {
    const sale = byId.get(c.id)!;
    return {
      source: sale.source,
      priceEur: sale.priceEur,
      normalizedPriceEur: c.priceEur75cl,
      saleDate: c.day,
      format: c.format,
      weight: c.weight,
      ...(sale.provenance ? { provenance: sale.provenance } : {}),
      ...(sale.reference ? { reference: sale.reference } : {}),
      house: c.house,
      saleKey: c.saleKey,
      lotsInSale: c.lotsInSale,
      ...(sale.venue ? { venue: sale.venue } : {}),
      ...(sale.saleName ? { saleName: sale.saleName } : {}),
      ...(sale.country ? { country: sale.country } : {}),
      ...(sale.currency ? { currency: sale.currency } : {}),
    };
  });
  const quoted = cote.basis === 'ventes-conclues' && cote.low !== null && cote.mid !== null && cote.high !== null;
  // Mêmes ventes que la cote ; sous 3 ventes distinctes, liquidité non calculée (null), comme la cote.
  const sales = cote.comparables.map((c) => ({ saleKey: c.saleKey, house: c.house, day: c.day, priceEur75cl: c.priceEur75cl }));
  return {
    basis: quoted ? 'ventes-comparables' : 'donnees-insuffisantes',
    currency: 'EUR',
    estimatedLow: quoted ? Math.round(cote.low! * condition.multiplier) : null,
    estimatedMid: quoted ? Math.round(cote.mid! * condition.multiplier) : null,
    estimatedHigh: quoted ? Math.round(cote.high! * condition.multiplier) : null,
    comparablesUsed: used,
    sources: [...new Set(used.map((u) => u.source))],
    asOf: cote.asOf,
    conditionImpact: condition,
    stats: {
      comparablesCount: cote.salesCount,
      lotsCount: cote.lotsCount,
      housesCount: cote.housesCount,
      sourcesCount: new Set(used.map((u) => u.source)).size,
      dispersionRatio: quoted ? cote.dispersion : null,
      medianAgeDays: cote.medianAgeDays,
    },
    marketConfidence: cote.confidence,
    decision: quoted ? cote.decision : 'abstention',
    explanation: cote.explanation,
    explanationCodes: cote.explanationCodes,
    liquidity: computeLiquidity(sales, options.asOf),
    trend12m: computeTrend12m(sales, options.asOf),
    methodVersion: cote.methodVersion,
    ...(cote.insufficientReason ? { insufficientReason: cote.insufficientReason } : {}),
    ...(cote.insufficientReasonCode ? { insufficientReasonCode: cote.insufficientReasonCode } : {}),
  };
}

@Injectable()
export class MarketValuationService {
  constructor(
    @Optional() @Inject(MARKET_SOURCES) private readonly sources: MarketSource[] = [],
  ) {}

  /**
   * Estimation adossée aux ventes comparables réelles (#69, #194) : calcul
   * unique de la cote (ventes distinctes, médiane pondérée, P25/P75), état
   * appliqué en dernier (#71). Sans aléa : deux appels identiques à la même
   * date `asOf` donnent le même résultat ; sans `asOf`, la date du jour.
   */
  async estimate(query: ValuationQuery, options: { asOf?: Date } = {}): Promise<MarketValuation> {
    // Seule lecture de l'horloge du moteur : le calcul (`computeCote`) reçoit `asOf`.
    const asOf = options.asOf ?? new Date();
    const collected: ComparableSale[] = [];
    for (const source of this.sources) {
      const sales = await source.findComparables({ nom: query.nom, millesime: query.millesime });
      collected.push(...sales);
    }
    return valuationFromComparables(collected, { asOf, condition: query.condition });
  }
}
