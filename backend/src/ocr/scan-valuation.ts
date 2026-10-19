import { MarketValuation } from '../market/market-valuation.service';
import { ScanValuation } from '../shared/types';

/**
 * Cote jointe au résultat d'un scan : simple projection de la valorisation
 * issue des ventes comparables. Sans données suffisantes, les montants sont
 * nuls — aucun barème ni heuristique OCR ne vient les remplacer.
 */
export function toScanValuation(market: MarketValuation): ScanValuation {
  return {
    basis: market.basis,
    currency: market.currency,
    estimatedLow: market.estimatedLow,
    estimatedMid: market.estimatedMid,
    estimatedHigh: market.estimatedHigh,
    comparablesCount: market.stats.comparablesCount,
    sources: [...market.sources],
    asOf: market.asOf,
    ...(market.insufficientReason ? { insufficientReason: market.insufficientReason } : {}),
  };
}
