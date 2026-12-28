import { MarketValuation } from '../market/market-valuation.service';
import { say } from '../common/lang';
import { BOTTLE_FORMATS } from '../market/market-source.interface';
import { ScanFormat, ScanValuation } from '../shared/types';
import type { CodedReason } from '../market/reason-codes';

/** Facteur d'équivalence 75 cl d'un format du moteur (`magnum` → 2), null s'il est inconnu. */
export function formatFactor(format: string | null | undefined): number | null {
  if (!format) return null;
  return (BOTTLE_FORMATS as Record<string, number>)[format] ?? null;
}

/**
 * Cote jointe au résultat d'un scan : projection de la valorisation issue des
 * ventes comparables. Sans données suffisantes, les montants sont nuls —
 * aucun barème ni heuristique OCR ne vient les remplacer.
 *
 * Le moteur ramène chaque vente à l'équivalent 75 cl : la cote est ensuite
 * multipliée par le facteur du format lu (magnum × 2, demi-bouteille × 0,5).
 * Une contenance non standard (50 cl…) n'a pas de cote : aucun facteur n'est
 * inventé. Format non lu : cote d'une 75 cl, signalée par `formatAssumed`.
 */
export function toScanValuation(market: MarketValuation, scanFormat?: Pick<ScanFormat, 'format' | 'volumeMl'> | null): ScanValuation {
  const base: Pick<ScanValuation, 'basis' | 'currency' | 'comparablesCount' | 'sources' | 'asOf' | 'decision'> = {
    basis: market.basis,
    currency: market.currency,
    comparablesCount: market.stats.comparablesCount,
    sources: [...market.sources],
    asOf: market.asOf,
    decision: market.decision,
  };

  if (scanFormat && !scanFormat.format) {
    return {
      ...base,
      basis: 'donnees-insuffisantes',
      decision: 'abstention',
      estimatedLow: null,
      estimatedMid: null,
      estimatedHigh: null,
      insufficientReason: say(
        `Contenance de ${scanFormat.volumeMl / 10} cl non standard : aucune cote n'est estimée pour ce format.`,
        `Capacidad de ${scanFormat.volumeMl / 10} cl no estándar: no se estima ninguna cotización para este formato.`,
      ),
      insufficientReasonCode: { code: 'scan.contenance-non-standard', params: { volumeMl: scanFormat.volumeMl } },
      formatAssumed: false,
    };
  }

  const format = scanFormat?.format ?? 'bouteille';
  const factor = formatFactor(format) ?? 1;
  const scale = (value: number | null) => (value === null ? null : Math.round(value * factor));
  return {
    ...base,
    estimatedLow: scale(market.estimatedLow),
    estimatedMid: scale(market.estimatedMid),
    estimatedHigh: scale(market.estimatedHigh),
    ...(market.insufficientReason ? { insufficientReason: market.insufficientReason } : {}),
    ...(market.insufficientReasonCode ? { insufficientReasonCode: market.insufficientReasonCode } : {}),
    format,
    formatFactor: factor,
    formatAssumed: !scanFormat,
  };
}

/** Cote non calculée (millésime à saisir, cuvée à choisir…) : aucun chiffre, la raison seule. */
export function pendingScanValuation(reasonCode: CodedReason, reason: string, scanFormat?: ScanFormat | null, wineId?: string): ScanValuation {
  return {
    pending: true,
    ...(wineId ? { wineId } : {}),
    basis: 'donnees-insuffisantes',
    decision: 'abstention',
    currency: 'EUR',
    estimatedLow: null,
    estimatedMid: null,
    estimatedHigh: null,
    comparablesCount: 0,
    sources: [],
    asOf: new Date().toISOString(),
    insufficientReason: reason,
    insufficientReasonCode: reasonCode,
    ...(scanFormat?.format ? { format: scanFormat.format, formatFactor: formatFactor(scanFormat.format) ?? 1 } : {}),
    formatAssumed: !scanFormat,
  };
}
